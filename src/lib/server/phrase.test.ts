import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { PhraseClient } from './phrase.js';

// Speed up tests by eliminating retry delays
vi.mock('./phrase.js', async (importOriginal) => {
	const mod = await importOriginal<typeof import('./phrase.js')>();

	// Re-export everything but patch the delay used internally
	return mod;
});

// We can't easily mock the private delay, so we'll mock at the fetch level
// and accept that retry tests need real (but short) delays.
// To avoid that, we stub setTimeout to fire immediately.
beforeEach(() => {
	vi.stubGlobal('fetch', vi.fn());
	// Make setTimeout fire callbacks immediately so retry delays don't slow tests
	vi.spyOn(globalThis, 'setTimeout').mockImplementation((fn: TimerHandler) => {
		if (typeof fn === 'function') fn();
		return 0 as unknown as ReturnType<typeof setTimeout>;
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

function mockFetchResponse(status: number, body: unknown, headers: Record<string, string> = {}) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json', ...headers }
	});
}

function mockFetchText(status: number, text: string, headers: Record<string, string> = {}) {
	return new Response(text, { status, headers });
}

describe('PhraseClient', () => {
	const client = new PhraseClient('test-token');

	describe('successful requests', () => {
		it('returns parsed JSON on 200', async () => {
			const data = [{ id: 'p1', name: 'Project 1', slug: 'project-1' }];
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, data));

			const result = await client.listProjects();
			expect(result).toEqual(data);
			expect(fetch).toHaveBeenCalledOnce();
		});

		it('sends authorization header', async () => {
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, []));

			await client.listProjects();

			const [, options] = vi.mocked(fetch).mock.calls[0];
			expect((options?.headers as Record<string, string>)['Authorization']).toBe('token test-token');
		});
	});

	describe('retry on 429 (rate limit)', () => {
		it('retries and succeeds on second attempt', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(429, 'Rate limited', { 'Retry-After': '1' }))
				.mockResolvedValueOnce(mockFetchResponse(200, []));

			const result = await client.listProjects();
			expect(result).toEqual([]);
			expect(fetch).toHaveBeenCalledTimes(2);
		});

		it('throws after max retries on persistent 429', async () => {
			vi.mocked(fetch)
				.mockResolvedValue(mockFetchText(429, 'Rate limited'));

			await expect(client.listProjects()).rejects.toThrow('Phrase API 429');
			expect(fetch).toHaveBeenCalledTimes(3);
		});
	});

	describe('retry on 5xx (server error)', () => {
		it('retries on 500 and succeeds', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(500, 'Internal Server Error'))
				.mockResolvedValueOnce(mockFetchResponse(200, [{ id: 'k1', name: 'key.one' }]));

			const result = await client.findKey('proj1', 'key.one');
			expect(result).toEqual({ id: 'k1', name: 'key.one' });
			expect(fetch).toHaveBeenCalledTimes(2);
		});

		it('retries on 502 and 503', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(502, 'Bad Gateway'))
				.mockResolvedValueOnce(mockFetchText(503, 'Service Unavailable'))
				.mockResolvedValueOnce(mockFetchResponse(200, []));

			const result = await client.listProjects();
			expect(result).toEqual([]);
			expect(fetch).toHaveBeenCalledTimes(3);
		});
	});

	describe('no retry on 4xx (client errors)', () => {
		it('throws immediately on 400', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(400, 'Bad Request'));

			await expect(client.listProjects()).rejects.toThrow('Phrase API 400');
			expect(fetch).toHaveBeenCalledOnce();
		});

		it('throws immediately on 403', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(403, 'Forbidden'));

			await expect(client.listProjects()).rejects.toThrow('Phrase API 403');
			expect(fetch).toHaveBeenCalledOnce();
		});

		it('throws immediately on 404', async () => {
			vi.mocked(fetch)
				.mockResolvedValueOnce(mockFetchText(404, 'Not Found'));

			await expect(client.listProjects()).rejects.toThrow('Phrase API 404');
			expect(fetch).toHaveBeenCalledOnce();
		});
	});

	describe('retry on network errors', () => {
		it('retries on fetch rejection and succeeds', async () => {
			vi.mocked(fetch)
				.mockRejectedValueOnce(new Error('Network error'))
				.mockResolvedValueOnce(mockFetchResponse(200, []));

			const result = await client.listProjects();
			expect(result).toEqual([]);
			expect(fetch).toHaveBeenCalledTimes(2);
		});

		it('throws after max retries on persistent network error', async () => {
			vi.mocked(fetch).mockRejectedValue(new Error('Connection refused'));

			await expect(client.listProjects()).rejects.toThrow('Connection refused');
			expect(fetch).toHaveBeenCalledTimes(3);
		});
	});

	describe('timeout', () => {
		it('passes AbortSignal to fetch', async () => {
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, []));

			await client.listProjects();

			const [, options] = vi.mocked(fetch).mock.calls[0];
			expect(options?.signal).toBeInstanceOf(AbortSignal);
		});
	});

	describe('findKey', () => {
		it('returns matching key by exact name', async () => {
			const keys = [
				{ id: 'k1', name: 'key.other' },
				{ id: 'k2', name: 'key.target' }
			];
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, keys));

			const result = await client.findKey('proj1', 'key.target');
			expect(result).toEqual({ id: 'k2', name: 'key.target' });
		});

		it('returns null when no exact match', async () => {
			const keys = [{ id: 'k1', name: 'key.other' }];
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, keys));

			const result = await client.findKey('proj1', 'key.target');
			expect(result).toBeNull();
		});
	});

	describe('getTranslation', () => {
		it('returns first translation', async () => {
			const translations = [{
				id: 't1',
				content: 'Hallo',
				key: { id: 'k1', name: 'greeting' },
				locale: { id: 'l1', name: 'German', code: 'de' }
			}];
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, translations));

			const result = await client.getTranslation('proj1', 'k1', 'l1');
			expect(result).toEqual(translations[0]);
		});

		it('returns null when empty', async () => {
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, []));

			const result = await client.getTranslation('proj1', 'k1', 'l1');
			expect(result).toBeNull();
		});
	});

	describe('testConnection', () => {
		it('returns true on success', async () => {
			vi.mocked(fetch).mockResolvedValueOnce(mockFetchResponse(200, []));
			expect(await client.testConnection()).toBe(true);
		});

		it('returns false on error', async () => {
			vi.mocked(fetch).mockRejectedValue(new Error('fail'));
			expect(await client.testConnection()).toBe(false);
		});
	});
});
