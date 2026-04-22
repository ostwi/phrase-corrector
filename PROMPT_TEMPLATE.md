# Translation Review Prompt Template

Use this prompt with Claude to generate translation suggestion JSON files for the Phrase Corrector app.

## How to use

1. Copy the prompt below
2. Replace the placeholders:
   - `{LANGUAGE_NAME}` — e.g., "German", "French", "Czech"
   - `{LANGUAGE_CODE}` — e.g., "de", "fr", "cs"
   - `{PROJECT_NAME}` — e.g., "Console", "Desktop"
   - `{PRODUCT_CONTEXT}` — brief description of the product for domain context
3. Attach the two translation files:
   - The English source file (en.json)
   - The target language file (e.g., de.json)
4. Run the prompt. For large files (1000+ keys), you may need to split into chunks of ~500 keys.

## The Prompt

---

You are a professional translator and localization QA specialist for {LANGUAGE_NAME} ({LANGUAGE_CODE}). You are reviewing translations for {PROJECT_NAME}, which is {PRODUCT_CONTEXT}.

I will provide you with two JSON files:
1. **en.json** — the English source translations
2. **{LANGUAGE_CODE}.json** — the current {LANGUAGE_NAME} translations

Your task is to find translation errors and generate a JSON file with correction suggestions.

## What to look for

Analyze EVERY key-value pair and flag issues in these categories:

### Critical errors (always flag)
- **Mistranslations**: meaning is wrong or significantly different from English
- **Untranslated strings**: target language value is identical to English (left untranslated)
- **Brand name translations**: product names like "Flip" must NOT be translated
- **Wrong context**: e.g., "customs agents" instead of "custom agents", "real estate" instead of "property" (software context)
- **Template variable errors**: missing, extra, or wrong `{{ variable }}` placeholders compared to English
- **HTML tag errors**: missing or broken `<b>`, `<strong>` etc. tags that exist in English

### Grammar and style errors (flag when clear)
- **Wrong grammatical case**: nominative vs genitive for headings, labels, column headers
- **Wrong verb form for buttons**: buttons should use imperative form, not infinitive or gerund/noun
- **Gender agreement errors**: wrong pronoun gender, adjective-noun disagreement
- **Capitalization issues**: lowercase first letter in UI labels/buttons that should be capitalized
- **Plural form errors**: wrong plural form or missing pluralization

### Minor issues (flag only if clearly wrong)
- **Unnatural phrasing**: calques from English that sound awkward in {LANGUAGE_NAME}
- **Inconsistent terminology**: same English term translated differently across the file
- **Punctuation errors**: extra/missing periods, wrong quotation marks, spacing issues

## What to SKIP
- Keys in `libs/shared/api` or auto-generated code
- Translation style preferences where both options are valid
- Minor word order differences that don't affect meaning
- Entries where the English source itself is broken (note it in the issue but suggest keeping current)

## Output format

Generate a JSON array where each entry has exactly these fields:

```json
[
  {
    "key": "the.exact.translation.key",
    "en": "The English source text",
    "current": "The current {LANGUAGE_NAME} translation",
    "issue": "Clear explanation of what's wrong and why, in English",
    "suggested": "Your corrected {LANGUAGE_NAME} translation"
  }
]
```

## Rules for the output
1. Only include keys that have actual issues — do NOT include correct translations
2. The `key` must exactly match the key in the JSON files
3. The `en` value must exactly match the English source
4. The `current` value must exactly match the current {LANGUAGE_NAME} translation
5. The `issue` explanation must be in English and be specific (not just "wrong translation")
6. The `suggested` value must be your corrected translation in {LANGUAGE_NAME}
7. Output ONLY the JSON array — no markdown, no commentary before or after

## Domain context for translation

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

## Processing instructions

1. Go through ALL keys systematically — do not skip sections
2. For files with 500+ keys, process in chunks and combine results
3. When in doubt about whether something is an error, include it with a clear explanation — the reviewer can decline it
4. Pay special attention to:
   - Button labels (must be imperative verb form)
   - Column headers (must be nominative case)
   - Status labels (consistent capitalization)
   - Error messages (must make sense to end users, no developer jargon)
   - Plural forms and grammatical gender

Now analyze the attached translation files and generate the JSON output.

---

## Example: Running for German Console translations

Prompt usage:
- {LANGUAGE_NAME} = German
- {LANGUAGE_CODE} = de
- {PROJECT_NAME} = Console
- {PRODUCT_CONTEXT} = an Angular-based admin interface for managing an employee communication platform. It handles user management, channels, analytics, settings, and integrations.

Attach:
- `/Users/jakub.ostwald/work/flip/console/assets/i18n/en.json`
- `/Users/jakub.ostwald/work/flip/console/assets/i18n/de.json`

## Translation file locations

| Project | Path | ~Keys |
|---------|------|-------|
| Console | `flip/console/assets/i18n/{lang}.json` | 1,415 |
| Desktop | `flip/desktop/assets/i18n/{lang}.json` | 1,265 |
| RAG Chatbot | `flip/rag-chatbot/chatbot/i18n/{lang}.json` | 12 |

Available languages: ar, bg, bs, cs, da, de, el, en, es, fr, gu, hi, hr, hu, it, ja, ko, ku, mk, nl, pl, pt, ro, ru, sk, sl, sr, sv, th, tr, uk, zh

## After generating the JSON

1. Save the output as e.g. `console_de_suggestions.json`
2. In the Phrase Corrector app → Settings:
   - Create a project (e.g., "console") if not exists
   - Add the language (e.g., "de") if not exists
   - Upload the JSON file via Import
3. Review the suggestions in the Review page
