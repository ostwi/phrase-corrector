import {
	getSetting,
	getAcceptedUnsynced,
	markSynced,
	getProject,
	getProjectLocales,
	getSuggestionByKey
} from './queries.js';
import type { PushItem, PushSource, SyncResult } from '../types.js';

interface PhraseProject {
	id: string;
	name: string;
	slug: string;
}

interface PhraseLocale {
	id: string;
	name: string;
	code: string;
}

interface PhraseKey {
	id: string;
	name: string;
}

interface PhraseTranslation {
	id: string;
	content: string;
	key: { id: string; name: string };
	locale: { id: string; name: string; code: string };
}

class PhraseApiError extends Error {
	constructor(
		message: string,
		public statusCode: number
	) {
		super(message);
		this.name = 'PhraseApiError';
	}
}

const MAX_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 10_000;
const CIRCUIT_BREAKER_THRESHOLD = 5;
const PER_ITEM_DELAY_MS = 200;

export class PhraseClient {
	constructor(
		private token: string,
		private baseUrl = 'https://api.phrase.com/v2'
	) {}

	private headers(): Record<string, string> {
		return {
			Authorization: `token ${this.token}`,
			'Content-Type': 'application/json'
		};
	}

	private async request<T>(path: string, options: RequestInit = {}): Promise<T> {
		const url = `${this.baseUrl}${path}`;

		for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

			try {
				const response = await fetch(url, {
					...options,
					headers: { ...this.headers(), ...options.headers },
					signal: controller.signal
				});

				clearTimeout(timeoutId);

				if (response.ok) {
					return response.json();
				}

				if ((response.status === 429 || response.status >= 500) && attempt < MAX_RETRIES - 1) {
					const retryAfter = response.headers.get('Retry-After');
					const delayMs = retryAfter
						? parseInt(retryAfter, 10) * 1000 || 2000
						: Math.min(1000 * 2 ** attempt, 8000);
					await delay(delayMs);
					continue;
				}

				const text = await response.text();
				throw new PhraseApiError(`Phrase API ${response.status}: ${text}`, response.status);
			} catch (err) {
				clearTimeout(timeoutId);

				if (err instanceof PhraseApiError) throw err;

				if (attempt < MAX_RETRIES - 1) {
					await delay(1000 * 2 ** attempt);
					continue;
				}

				throw new PhraseApiError(
					err instanceof Error ? err.message : 'Request failed',
					0
				);
			}
		}

		throw new PhraseApiError('Max retries exceeded', 0);
	}

	async testConnection(): Promise<boolean> {
		try {
			await this.request('/projects?per_page=1');
			return true;
		} catch {
			return false;
		}
	}

	async listProjects(): Promise<PhraseProject[]> {
		return this.request<PhraseProject[]>('/projects?per_page=100');
	}

	async listLocales(projectId: string): Promise<PhraseLocale[]> {
		return this.request<PhraseLocale[]>(`/projects/${encodeURIComponent(projectId)}/locales?per_page=100`);
	}

	async findKey(projectId: string, keyName: string): Promise<PhraseKey | null> {
		const keys = await this.request<PhraseKey[]>(
			`/projects/${encodeURIComponent(projectId)}/keys?q=name:${encodeURIComponent(keyName)}&per_page=5`
		);
		return keys.find((k) => k.name === keyName) ?? null;
	}

	async searchKeys(projectId: string, query: string, perPage = 50): Promise<PhraseKey[]> {
		const q = query.trim();
		if (!q) return [];
		return this.request<PhraseKey[]>(
			`/projects/${encodeURIComponent(projectId)}/keys?q=${encodeURIComponent(q)}&per_page=${perPage}`
		);
	}

	async getTranslation(
		projectId: string,
		keyId: string,
		localeId: string
	): Promise<PhraseTranslation | null> {
		const translations = await this.request<PhraseTranslation[]>(
			`/projects/${encodeURIComponent(projectId)}/translations?key_id=${encodeURIComponent(keyId)}&locale_id=${encodeURIComponent(localeId)}&per_page=1`
		);
		return translations[0] ?? null;
	}

	async updateTranslation(
		projectId: string,
		translationId: string,
		content: string
	): Promise<PhraseTranslation> {
		return this.request<PhraseTranslation>(
			`/projects/${encodeURIComponent(projectId)}/translations/${encodeURIComponent(translationId)}`,
			{
				method: 'PATCH',
				body: JSON.stringify({ content })
			}
		);
	}
}

export async function createPhraseClient(db: D1Database): Promise<PhraseClient | null> {
	const token = await getSetting(db, 'api_token');
	if (!token) return null;
	return new PhraseClient(token);
}

function delay(ms: number): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, ms));
}

type PushOutcome =
	| { status: 'synced'; keyId: string; translationId: string }
	| { status: 'skipped'; reason: string };

async function pushOne(
	client: PhraseClient,
	phraseProjectId: string,
	phraseLocaleId: string,
	keyName: string,
	content: string
): Promise<PushOutcome> {
	const key = await client.findKey(phraseProjectId, keyName);
	if (!key) return { status: 'skipped', reason: 'Key not found in Phrase' };

	const translation = await client.getTranslation(phraseProjectId, key.id, phraseLocaleId);
	if (!translation) return { status: 'skipped', reason: 'Translation not found for this locale' };

	await client.updateTranslation(phraseProjectId, translation.id, content);
	return { status: 'synced', keyId: key.id, translationId: translation.id };
}

export async function syncAccepted(db: D1Database, projectSlug: string, language: string): Promise<SyncResult> {
	const token = await getSetting(db, 'api_token');
	if (!token) {
		throw new Error('Phrase API token not configured. Set it in Settings.');
	}

	const project = await getProject(db, projectSlug);
	if (!project) {
		throw new Error(`Project "${projectSlug}" not found.`);
	}
	if (!project.phrase_project_id) {
		throw new Error(`Phrase project ID not configured for "${projectSlug}". Set it in Settings.`);
	}

	const locales = await getProjectLocales(db, projectSlug);
	const locale = locales.find((l) => l.language === language);
	if (!locale?.phrase_locale_id) {
		throw new Error(`Phrase locale ID not configured for "${projectSlug}/${language}". Set it in Settings.`);
	}

	const client = new PhraseClient(token);
	const suggestions = await getAcceptedUnsynced(db, projectSlug, language);

	const result: SyncResult = { total: suggestions.length, synced: 0, skipped: 0, errors: [] };

	let consecutiveErrors = 0;

	for (const suggestion of suggestions) {
		if (consecutiveErrors >= CIRCUIT_BREAKER_THRESHOLD) {
			const remaining = suggestions.length - result.synced - result.skipped - result.errors.length;
			result.errors.push({
				key: 'CIRCUIT_BREAKER',
				error: `Aborted after ${CIRCUIT_BREAKER_THRESHOLD} consecutive errors. ${remaining} item(s) skipped.`
			});
			result.aborted = true;
			break;
		}

		try {
			const translationContent = suggestion.final_target ?? suggestion.suggested_target;
			const outcome = await pushOne(
				client,
				project.phrase_project_id,
				locale.phrase_locale_id,
				suggestion.key,
				translationContent
			);

			if (outcome.status === 'skipped') {
				result.skipped++;
				result.errors.push({ key: suggestion.key, error: outcome.reason });
			} else {
				await markSynced(db, suggestion.id, outcome.keyId, outcome.translationId);
				result.synced++;
				consecutiveErrors = 0;
			}

			await delay(PER_ITEM_DELAY_MS);
		} catch (err) {
			consecutiveErrors++;
			const message = err instanceof Error ? err.message : 'Unknown error';
			result.errors.push({ key: suggestion.key, error: message });
		}
	}

	return result;
}

function pickSource(suggestion: {
	suggested_target: string;
	final_target: string | null;
	current_target: string;
	en: string;
}, source: PushSource): string | null {
	if (source === 'final_target') return suggestion.final_target;
	return suggestion[source];
}

export async function syncExplicit(
	db: D1Database,
	projectSlug: string,
	source: PushSource,
	items: PushItem[]
): Promise<SyncResult> {
	const token = await getSetting(db, 'api_token');
	if (!token) {
		throw new Error('Phrase API token not configured. Set it in Settings.');
	}

	const project = await getProject(db, projectSlug);
	if (!project) {
		throw new Error(`Project "${projectSlug}" not found.`);
	}
	if (!project.phrase_project_id) {
		throw new Error(`Phrase project ID not configured for "${projectSlug}". Set it in Settings.`);
	}

	const locales = await getProjectLocales(db, projectSlug);
	const localeByLanguage = new Map(locales.map((l) => [l.language, l]));

	const client = new PhraseClient(token);
	const result: SyncResult = { total: items.length, synced: 0, skipped: 0, errors: [] };

	let consecutiveErrors = 0;

	for (const item of items) {
		if (consecutiveErrors >= CIRCUIT_BREAKER_THRESHOLD) {
			const remaining = items.length - result.synced - result.skipped - result.errors.length;
			result.errors.push({
				key: 'CIRCUIT_BREAKER',
				error: `Aborted after ${CIRCUIT_BREAKER_THRESHOLD} consecutive errors. ${remaining} item(s) skipped.`
			});
			result.aborted = true;
			break;
		}

		const label = `${item.key} [${item.language}]`;

		const locale = localeByLanguage.get(item.language);
		if (!locale?.phrase_locale_id) {
			result.skipped++;
			result.errors.push({ key: label, error: `Phrase locale ID not configured for "${item.language}"` });
			continue;
		}

		const suggestion = await getSuggestionByKey(db, projectSlug, item.language, item.key);
		if (!suggestion) {
			result.skipped++;
			result.errors.push({ key: label, error: 'No local entry for this key/language' });
			continue;
		}

		const content = pickSource(suggestion, source);
		if (content === null || content === undefined) {
			result.skipped++;
			result.errors.push({ key: label, error: `Source field "${source}" is empty for this entry` });
			continue;
		}

		try {
			const outcome = await pushOne(
				client,
				project.phrase_project_id,
				locale.phrase_locale_id,
				item.key,
				content
			);

			if (outcome.status === 'skipped') {
				result.skipped++;
				result.errors.push({ key: label, error: outcome.reason });
			} else {
				if (suggestion.status === 'accepted') {
					await markSynced(db, suggestion.id, outcome.keyId, outcome.translationId);
				}
				result.synced++;
				consecutiveErrors = 0;
			}

			await delay(PER_ITEM_DELAY_MS);
		} catch (err) {
			consecutiveErrors++;
			const message = err instanceof Error ? err.message : 'Unknown error';
			result.errors.push({ key: label, error: message });
		}
	}

	return result;
}
