import { describe, it, expect, vi, beforeEach } from 'vitest';
import type Database from 'better-sqlite3';
import type { Suggestion } from '../types.js';

// Mock queries module
vi.mock('./queries.js', () => ({
	getSetting: vi.fn(),
	getProject: vi.fn(),
	getProjectLocales: vi.fn(),
	getAcceptedUnsynced: vi.fn(),
	markSynced: vi.fn()
}));

// Make setTimeout fire immediately so delay() doesn't slow tests
vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn: TimerHandler) => {
	if (typeof fn === 'function') fn();
	return 0 as unknown as ReturnType<typeof setTimeout>;
});

// Mock fetch for PhraseClient
vi.stubGlobal('fetch', vi.fn());

import { syncAccepted } from './phrase.js';
import { getSetting, getProject, getProjectLocales, getAcceptedUnsynced, markSynced } from './queries.js';

const mockDb = {} as unknown as Database.Database;

function makeSuggestion(id: number, key: string, overrides: Partial<Suggestion> = {}): Suggestion {
	return {
		id,
		project: 'test-project',
		language: 'de',
		key,
		en: 'English',
		current_target: 'Current',
		issue: 'Issue',
		suggested_target: 'Suggested',
		status: 'accepted',
		final_target: null,
		edited_at: null,
		synced_at: null,
		phrase_key_id: null,
		phrase_translation_id: null,
		created_at: '2025-01-01',
		...overrides
	};
}

function resp(status: number, body: unknown) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
}

function setupStandardMocks() {
	vi.mocked(getSetting).mockReturnValue('test-token');
	vi.mocked(getProject).mockReturnValue({
		id: 'test-project',
		name: 'Test Project',
		phrase_project_id: 'phrase-proj-1',
		created_at: '2025-01-01'
	});
	vi.mocked(getProjectLocales).mockReturnValue([
		{ project_id: 'test-project', language: 'de', phrase_locale_id: 'locale-de' }
	]);
	vi.mocked(markSynced).mockReturnValue(undefined);
}

// Mock the 3 API calls for a successful sync of one suggestion.
// findKey needs to return a key whose name matches the suggestion's key.
function queueSuccessfulSync(keyName: string, keyId: string, translationId: string) {
	const mockFn = vi.mocked(fetch);
	mockFn.mockResolvedValueOnce(resp(200, [{ id: keyId, name: keyName }]));
	mockFn.mockResolvedValueOnce(resp(200, [{
		id: translationId, content: 'old',
		key: { id: keyId, name: keyName },
		locale: { id: 'locale-de', name: 'German', code: 'de' }
	}]));
	mockFn.mockResolvedValueOnce(resp(200, {
		id: translationId, content: 'new',
		key: { id: keyId, name: keyName },
		locale: { id: 'locale-de', name: 'German', code: 'de' }
	}));
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('syncAccepted', () => {
	describe('precondition checks', () => {
		it('throws when API token is not configured', async () => {
			vi.mocked(getSetting).mockReturnValue(null);

			await expect(syncAccepted(mockDb, 'test-project', 'de'))
				.rejects.toThrow('Phrase API token not configured');
		});

		it('throws when project is not found', async () => {
			vi.mocked(getSetting).mockReturnValue('token');
			vi.mocked(getProject).mockReturnValue(null);

			await expect(syncAccepted(mockDb, 'missing', 'de'))
				.rejects.toThrow('Project "missing" not found');
		});

		it('throws when phrase_project_id is not set', async () => {
			vi.mocked(getSetting).mockReturnValue('token');
			vi.mocked(getProject).mockReturnValue({
				id: 'test', name: 'Test', phrase_project_id: null, created_at: ''
			});

			await expect(syncAccepted(mockDb, 'test', 'de'))
				.rejects.toThrow('Phrase project ID not configured');
		});

		it('throws when locale is not configured', async () => {
			vi.mocked(getSetting).mockReturnValue('token');
			vi.mocked(getProject).mockReturnValue({
				id: 'test', name: 'Test', phrase_project_id: 'pp1', created_at: ''
			});
			vi.mocked(getProjectLocales).mockReturnValue([]);

			await expect(syncAccepted(mockDb, 'test', 'de'))
				.rejects.toThrow('Phrase locale ID not configured');
		});
	});

	describe('successful sync', () => {
		it('syncs all suggestions and returns correct counts', async () => {
			setupStandardMocks();
			vi.mocked(getAcceptedUnsynced).mockReturnValue([
				makeSuggestion(1, 'key.one'),
				makeSuggestion(2, 'key.two')
			]);

			queueSuccessfulSync('key.one', 'k1', 't1');
			queueSuccessfulSync('key.two', 'k2', 't2');

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.total).toBe(2);
			expect(result.synced).toBe(2);
			expect(result.skipped).toBe(0);
			expect(result.errors).toHaveLength(0);
			expect(result.aborted).toBeUndefined();
			expect(markSynced).toHaveBeenCalledTimes(2);
		});

		it('uses final_target when available', async () => {
			setupStandardMocks();
			vi.mocked(getAcceptedUnsynced).mockReturnValue([
				makeSuggestion(1, 'key.one', { final_target: 'Edited translation' })
			]);

			queueSuccessfulSync('key.one', 'k1', 't1');

			await syncAccepted(mockDb, 'test-project', 'de');

			// The PATCH call (3rd fetch) should contain the final_target
			const patchCall = vi.mocked(fetch).mock.calls[2];
			const body = JSON.parse(patchCall[1]?.body as string);
			expect(body.content).toBe('Edited translation');
		});

		it('returns empty result when no suggestions to sync', async () => {
			setupStandardMocks();
			vi.mocked(getAcceptedUnsynced).mockReturnValue([]);

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.total).toBe(0);
			expect(result.synced).toBe(0);
			expect(fetch).not.toHaveBeenCalled();
		});
	});

	describe('skipped items', () => {
		it('skips when key not found in Phrase', async () => {
			setupStandardMocks();
			vi.mocked(getAcceptedUnsynced).mockReturnValue([
				makeSuggestion(1, 'missing.key')
			]);

			// findKey returns empty array (no match)
			vi.mocked(fetch).mockResolvedValueOnce(resp(200, []));

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.skipped).toBe(1);
			expect(result.synced).toBe(0);
			expect(result.errors[0].error).toContain('Key not found');
		});

		it('skips when translation not found for locale', async () => {
			setupStandardMocks();
			vi.mocked(getAcceptedUnsynced).mockReturnValue([
				makeSuggestion(1, 'key.one')
			]);

			// findKey succeeds
			vi.mocked(fetch).mockResolvedValueOnce(resp(200, [{ id: 'k1', name: 'key.one' }]));
			// getTranslation returns empty
			vi.mocked(fetch).mockResolvedValueOnce(resp(200, []));

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.skipped).toBe(1);
			expect(result.errors[0].error).toContain('Translation not found');
		});
	});

	describe('circuit breaker', () => {
		it('aborts after 5 consecutive API errors', async () => {
			setupStandardMocks();
			const suggestions = Array.from({ length: 8 }, (_, i) =>
				makeSuggestion(i + 1, `key.${i + 1}`)
			);
			vi.mocked(getAcceptedUnsynced).mockReturnValue(suggestions);

			// Each call returns a fresh 400 response (non-retryable, throws immediately)
			vi.mocked(fetch).mockImplementation(() =>
				Promise.resolve(new Response('Bad Request', { status: 400 }))
			);

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.aborted).toBe(true);
			expect(result.errors.at(-1)?.key).toBe('CIRCUIT_BREAKER');
			expect(result.errors.at(-1)?.error).toContain('Aborted after 5 consecutive errors');
			expect(result.synced).toBe(0);
		});

		it('does not trip on skipped items (key not found)', async () => {
			setupStandardMocks();
			const suggestions = Array.from({ length: 7 }, (_, i) =>
				makeSuggestion(i + 1, `missing.${i + 1}`)
			);
			vi.mocked(getAcceptedUnsynced).mockReturnValue(suggestions);

			// findKey always returns empty (key not found) — this is a skip, not an error
			vi.mocked(fetch).mockImplementation(() =>
				Promise.resolve(resp(200, []))
			);

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.aborted).toBeUndefined();
			expect(result.skipped).toBe(7);
			expect(result.total).toBe(7);
		});

		it('resets consecutive error count on success', async () => {
			setupStandardMocks();
			// Pattern: 4 errors, 1 success, 4 errors — should NOT trip (resets at success)
			const suggestions = Array.from({ length: 9 }, (_, i) =>
				makeSuggestion(i + 1, `key.${i + 1}`)
			);
			vi.mocked(getAcceptedUnsynced).mockReturnValue(suggestions);

			const mockFn = vi.mocked(fetch);
			// 4 failures (1 fetch call each — findKey returns 400)
			for (let i = 0; i < 4; i++) {
				mockFn.mockResolvedValueOnce(new Response('Bad', { status: 400 }));
			}
			// 1 success (3 API calls for key.5)
			queueSuccessfulSync('key.5', 'k5', 't5');
			// 4 more failures
			for (let i = 0; i < 4; i++) {
				mockFn.mockResolvedValueOnce(new Response('Bad', { status: 400 }));
			}

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.aborted).toBeUndefined();
			expect(result.synced).toBe(1);
			expect(result.errors).toHaveLength(8);
		});

		it('trips if errors resume after reset and hit threshold', async () => {
			setupStandardMocks();
			// Pattern: 4 errors, 1 success, 5+ errors — SHOULD trip
			const suggestions = Array.from({ length: 12 }, (_, i) =>
				makeSuggestion(i + 1, `key.${i + 1}`)
			);
			vi.mocked(getAcceptedUnsynced).mockReturnValue(suggestions);

			const mockFn = vi.mocked(fetch);
			// 4 failures
			for (let i = 0; i < 4; i++) {
				mockFn.mockResolvedValueOnce(new Response('Bad', { status: 400 }));
			}
			// 1 success
			queueSuccessfulSync('key.5', 'k5', 't5');
			// 5 failures (trips circuit breaker)
			for (let i = 0; i < 5; i++) {
				mockFn.mockResolvedValueOnce(new Response('Bad', { status: 400 }));
			}

			const result = await syncAccepted(mockDb, 'test-project', 'de');

			expect(result.aborted).toBe(true);
			expect(result.synced).toBe(1);
			expect(result.errors.at(-1)?.key).toBe('CIRCUIT_BREAKER');
		});
	});
});
