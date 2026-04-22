#!/usr/bin/env -S .venv/bin/python3
"""
Run translation review through a local LLM (LM Studio) key-by-key in chunks.
Uses the logic from PROMPT_TEMPLATE.md against the OpenAI-compatible API.

Usage:
    python run_local_llm.py --project console --lang de
    python run_local_llm.py --project desktop --lang fr --chunk-size 30
    python run_local_llm.py --project console --lang de --start-from 500  # resume from key index
"""

import argparse
import json
import sys
import time
from pathlib import Path
from openai import OpenAI

# ── Config ──────────────────────────────────────────────────────────────────

LM_STUDIO_URL = "http://localhost:1234/v1"
LM_STUDIO_API_KEY = "lm-studio"  # LM Studio doesn't check this but requires it

PROJECT_PATHS = {
    "console": Path.home() / "work/flip/console/assets/i18n",
    "desktop": Path.home() / "work/flip/desktop/assets/i18n",
    "rag-chatbot": Path.home() / "work/flip/rag-chatbot/chatbot/i18n",
}

PROJECT_CONTEXTS = {
    "console": "an Angular-based admin interface for managing an employee communication platform. It handles user management, channels, analytics, settings, and integrations.",
    "desktop": "a desktop application for an employee communication platform, used by employees to read posts, chat, and interact with company content.",
    "rag-chatbot": "an AI chatbot widget embedded in the employee communication platform.",
}

OUTPUT_DIR = Path(__file__).parent / "suggestions"

LANGUAGE_NAMES = {
    "ar": "Arabic", "bg": "Bulgarian", "bs": "Bosnian", "cs": "Czech",
    "da": "Danish", "de": "German", "el": "Greek", "es": "Spanish",
    "fr": "French", "gu": "Gujarati", "hi": "Hindi", "hr": "Croatian",
    "hu": "Hungarian", "it": "Italian", "ja": "Japanese", "ko": "Korean",
    "ku": "Kurdish", "mk": "Macedonian", "nl": "Dutch", "pl": "Polish",
    "pt": "Portuguese", "ro": "Romanian", "ru": "Russian", "sk": "Slovak",
    "sl": "Slovenian", "sr": "Serbian", "sv": "Swedish", "th": "Thai",
    "tr": "Turkish", "uk": "Ukrainian", "zh": "Chinese",
}


# ── System prompt (adapted from PROMPT_TEMPLATE.md) ────────────────────────

def build_system_prompt(lang_name: str, lang_code: str, project_name: str, product_context: str) -> str:
    return f"""You are a professional translator and localization QA specialist for {lang_name} ({lang_code}). You are reviewing translations for {project_name}, which is {product_context}.

You will receive a batch of translation key-value pairs with their English source and current {lang_name} translation. Analyze each one and flag issues.

## What to look for

### Critical errors (always flag)
- Mistranslations: meaning is wrong or significantly different from English
- Untranslated strings: target language value is identical to English (left untranslated)
- Brand name translations: product names like "Flip" must NOT be translated
- Wrong context: e.g., "customs agents" instead of "custom agents", "real estate" instead of "property" (software context)
- Template variable errors: missing, extra, or wrong {{{{ variable }}}} placeholders compared to English
- HTML tag errors: missing or broken <b>, <strong> etc. tags that exist in English

### Grammar and style errors (flag when clear)
- Wrong grammatical case: nominative vs genitive for headings, labels, column headers
- Wrong verb form for buttons: buttons should use imperative form, not infinitive or gerund/noun
- Gender agreement errors: wrong pronoun gender, adjective-noun disagreement
- Capitalization issues: lowercase first letter in UI labels/buttons that should be capitalized
- Plural form errors: wrong plural form or missing pluralization

### Minor issues (flag only if clearly wrong)
- Unnatural phrasing: calques from English that sound awkward in {lang_name}
- Inconsistent terminology: same English term translated differently
- Punctuation errors: extra/missing periods, wrong quotation marks, spacing issues

## What to SKIP
- Keys in libs/shared/api or auto-generated code
- Translation style preferences where both options are valid
- Minor word order differences that don't affect meaning
- Entries where the English source itself is broken

## Domain context

This is a B2B employee communication platform. Key terminology:
- "Channel" = communication channel (like Slack), not TV channel
- "Post" = a message/article published in a channel
- "User group" = a group of users (NOT "members", NOT "supporters")
- "Feature" = software feature/function (NOT "trait" or "characteristic")
- "Custom" = bespoke/user-defined (NOT "customs" as in border control)
- "Assignment" = assigning users to roles/groups (NOT "task" or "homework")
- "Branding" = visual identity/theme (NOT "brands" as in product brands)
- "Credentials" = login credentials (NOT "references" or "certificates")
- "Retention policy" = data retention (NOT "rental policy")
- "Report content" = flag/report inappropriate content (NOT "report document contents")
- "Flip" = product name, NEVER translate it
- "Flow" / "Flip Flow" = product feature name, keep as-is

## Output format

Return ONLY a JSON array of objects for keys that have issues. Each object must have exactly these fields:
- "key": the exact translation key
- "en": the English source text (exact)
- "current": the current {lang_name} translation (exact)
- "issue": clear explanation in English of what's wrong
- "suggested": your corrected {lang_name} translation

If NO keys in the batch have issues, return an empty array: []

Output ONLY valid JSON — no markdown fences, no commentary."""


# ── Chunk processing ────────────────────────────────────────────────────────

def build_user_message(keys_chunk: list[tuple[str, str, str]]) -> str:
    """Build the user message for a chunk of (key, en_value, target_value) tuples."""
    lines = ["Analyze these translation pairs:\n"]
    for key, en_val, target_val in keys_chunk:
        lines.append(f"Key: {key}")
        lines.append(f"  EN: {en_val}")
        lines.append(f"  Current: {target_val}")
        lines.append("")
    return "\n".join(lines)


def parse_llm_response(content: str) -> list[dict]:
    """Try to extract a JSON array from the LLM response."""
    content = content.strip()
    # Strip markdown code fences if present
    if content.startswith("```"):
        first_newline = content.index("\n")
        content = content[first_newline + 1:]
        if content.endswith("```"):
            content = content[:-3].strip()

    try:
        result = json.loads(content)
        if isinstance(result, list):
            return result
        return []
    except json.JSONDecodeError:
        # Try to find a JSON array in the response
        start = content.find("[")
        end = content.rfind("]")
        if start != -1 and end != -1:
            try:
                return json.loads(content[start:end + 1])
            except json.JSONDecodeError:
                pass
        print(f"  ⚠ Failed to parse LLM response as JSON. Raw:\n{content[:200]}...", file=sys.stderr)
        return []


def process_chunk(
    client: OpenAI,
    model: str,
    system_prompt: str,
    chunk: list[tuple[str, str, str]],
    chunk_index: int,
    total_chunks: int,
    temperature: float,
) -> list[dict]:
    """Send a chunk to the LLM and return parsed suggestions."""
    user_msg = build_user_message(chunk)
    key_start = chunk[0][0]
    key_end = chunk[-1][0]

    print(f"  Chunk {chunk_index + 1}/{total_chunks} ({len(chunk)} keys: {key_start} … {key_end})")

    try:
        response = client.chat.completions.create(
            model=model,
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_msg},
            ],
            temperature=temperature,
            max_tokens=4096,
        )
        content = response.choices[0].message.content or "[]"
        suggestions = parse_llm_response(content)
        if suggestions:
            print(f"    → Found {len(suggestions)} issue(s)")
        return suggestions

    except Exception as e:
        print(f"    ✗ Error: {e}", file=sys.stderr)
        return []


# ── Main ────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Run translation review via local LLM (LM Studio)")
    parser.add_argument("--project", required=True, choices=PROJECT_PATHS.keys(), help="Project to review")
    parser.add_argument("--lang", required=True, help="Target language code (e.g., de, fr, cs)")
    parser.add_argument("--chunk-size", type=int, default=50, help="Keys per LLM call (default: 50)")
    parser.add_argument("--start-from", type=int, default=0, help="Start from key index N (for resuming)")
    parser.add_argument("--model", default="", help="Model name (empty = use whatever is loaded in LM Studio)")
    parser.add_argument("--temperature", type=float, default=0.3, help="LLM temperature (default: 0.3)")
    parser.add_argument("--url", default=LM_STUDIO_URL, help=f"LM Studio API URL (default: {LM_STUDIO_URL})")
    parser.add_argument("--append", action="store_true", help="Append to existing output file instead of overwriting")
    args = parser.parse_args()

    lang_code = args.lang
    lang_name = LANGUAGE_NAMES.get(lang_code)
    if not lang_name:
        print(f"Unknown language code: {lang_code}. Known: {', '.join(sorted(LANGUAGE_NAMES))}", file=sys.stderr)
        sys.exit(1)

    project_path = PROJECT_PATHS[args.project]
    en_path = project_path / "en.json"
    target_path = project_path / f"{lang_code}.json"

    if not en_path.exists():
        print(f"English file not found: {en_path}", file=sys.stderr)
        sys.exit(1)
    if not target_path.exists():
        print(f"Target file not found: {target_path}", file=sys.stderr)
        sys.exit(1)

    # Load translation files
    en_data = json.loads(en_path.read_text(encoding="utf-8"))
    target_data = json.loads(target_path.read_text(encoding="utf-8"))

    # Build list of (key, en_value, target_value) — only keys present in both files
    pairs = []
    for key in en_data:
        if key in target_data:
            pairs.append((key, en_data[key], target_data[key]))

    pairs = pairs[args.start_from:]
    total_keys = len(pairs)
    print(f"Project: {args.project} | Language: {lang_name} ({lang_code})")
    print(f"Keys to process: {total_keys} (starting from index {args.start_from})")

    # Chunk the pairs
    chunks = [pairs[i:i + args.chunk_size] for i in range(0, len(pairs), args.chunk_size)]
    print(f"Chunks: {len(chunks)} (size {args.chunk_size})")

    # Resolve model
    client = OpenAI(base_url=args.url, api_key=LM_STUDIO_API_KEY)
    model = args.model
    if not model:
        try:
            models = client.models.list()
            if models.data:
                model = models.data[0].id
                print(f"Model: {model}")
            else:
                print("No model loaded in LM Studio. Load a model and retry.", file=sys.stderr)
                sys.exit(1)
        except Exception as e:
            print(f"Cannot connect to LM Studio at {args.url}: {e}", file=sys.stderr)
            sys.exit(1)

    # Build prompt
    project_display = args.project.title()
    system_prompt = build_system_prompt(lang_name, lang_code, project_display, PROJECT_CONTEXTS[args.project])

    # Output file
    output_file = OUTPUT_DIR / f"{args.project}_{lang_code}.json"
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    # Load existing results if appending
    all_suggestions: list[dict] = []
    if args.append and output_file.exists():
        existing = json.loads(output_file.read_text(encoding="utf-8"))
        if isinstance(existing, list):
            all_suggestions = existing
            print(f"Appending to existing file ({len(all_suggestions)} existing suggestions)")

    # Process
    start_time = time.time()
    for i, chunk in enumerate(chunks):
        chunk_suggestions = process_chunk(client, model, system_prompt, chunk, i, len(chunks), args.temperature)
        all_suggestions.extend(chunk_suggestions)

        # Save after each chunk (crash-safe)
        output_file.write_text(json.dumps(all_suggestions, indent=2, ensure_ascii=False), encoding="utf-8")

    elapsed = time.time() - start_time
    print(f"\nDone in {elapsed:.0f}s — {len(all_suggestions)} total suggestions → {output_file}")


if __name__ == "__main__":
    main()
