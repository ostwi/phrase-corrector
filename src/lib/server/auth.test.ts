import { describe, it, expect, vi, beforeEach } from 'vitest';
import { deriveSessionToken } from './auth.js';

// Mock import.meta.env.DEV to false so the wrangler proxy block is skipped
vi.stubEnv('DEV', false);

// We test the auth logic by re-implementing the same checks the hook performs,
// since importing hooks.server.ts directly triggers top-level wrangler imports.
// Instead, we extract and test the auth decision logic.

// This mirrors the logic in hooks.server.ts handle function
// Cookie is now compared against a derived session token, not the raw secret
async function authCheck(opts: {
	pathname: string;
	secret: string | undefined;
	cookie: string | undefined;
	authHeader: string | null;
}): Promise<{ action: 'allow' } | { action: 'deny'; status: number; location?: string }> {
	const { pathname, secret, cookie, authHeader } = opts;

	// No secret = auth disabled
	if (!secret) return { action: 'allow' };

	// Allow login routes
	if (pathname === '/login' || pathname.startsWith('/api/auth/')) {
		return { action: 'allow' };
	}

	// Check cookie against derived token
	const sessionToken = await deriveSessionToken(secret);
	if (cookie === sessionToken) return { action: 'allow' };

	// Check bearer token
	if (authHeader === `Bearer ${secret}`) return { action: 'allow' };

	// Deny
	if (pathname.startsWith('/api/')) {
		return { action: 'deny', status: 401 };
	}
	return { action: 'deny', status: 302, location: '/login' };
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe('deriveSessionToken', () => {
	it('returns a deterministic hex string', async () => {
		const token1 = await deriveSessionToken('test-secret');
		const token2 = await deriveSessionToken('test-secret');
		expect(token1).toBe(token2);
		expect(token1).toMatch(/^[0-9a-f]{64}$/);
	});

	it('produces different tokens for different secrets', async () => {
		const token1 = await deriveSessionToken('secret-a');
		const token2 = await deriveSessionToken('secret-b');
		expect(token1).not.toBe(token2);
	});

	it('does not return the raw secret', async () => {
		const secret = 'my-password';
		const token = await deriveSessionToken(secret);
		expect(token).not.toBe(secret);
		expect(token).not.toContain(secret);
	});
});

describe('auth middleware logic', () => {
	const SECRET = 'my-secret-password';
	let DERIVED_TOKEN: string;

	beforeEach(async () => {
		DERIVED_TOKEN = await deriveSessionToken(SECRET);
	});

	describe('when AUTH_SECRET is not set', () => {
		it('allows all requests', async () => {
			expect(await authCheck({ pathname: '/', secret: undefined, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'allow' });
		});

		it('allows API requests', async () => {
			expect(await authCheck({ pathname: '/api/suggestions', secret: undefined, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'allow' });
		});
	});

	describe('public routes bypass auth', () => {
		it('allows /login', async () => {
			expect(await authCheck({ pathname: '/login', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'allow' });
		});

		it('allows /api/auth/login', async () => {
			expect(await authCheck({ pathname: '/api/auth/login', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'allow' });
		});

		it('allows /api/auth/logout', async () => {
			expect(await authCheck({ pathname: '/api/auth/logout', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'allow' });
		});
	});

	describe('cookie authentication', () => {
		it('allows requests with valid session cookie (derived token)', async () => {
			expect(await authCheck({ pathname: '/', secret: SECRET, cookie: DERIVED_TOKEN, authHeader: null }))
				.toEqual({ action: 'allow' });
		});

		it('allows API requests with valid session cookie', async () => {
			expect(await authCheck({ pathname: '/api/suggestions', secret: SECRET, cookie: DERIVED_TOKEN, authHeader: null }))
				.toEqual({ action: 'allow' });
		});

		it('rejects requests with the raw secret as cookie', async () => {
			const result = await authCheck({ pathname: '/', secret: SECRET, cookie: SECRET, authHeader: null });
			expect(result.action).toBe('deny');
		});

		it('rejects requests with wrong cookie', async () => {
			const result = await authCheck({ pathname: '/', secret: SECRET, cookie: 'wrong', authHeader: null });
			expect(result.action).toBe('deny');
		});
	});

	describe('bearer token authentication', () => {
		it('allows requests with valid bearer token', async () => {
			expect(await authCheck({ pathname: '/api/suggestions', secret: SECRET, cookie: undefined, authHeader: `Bearer ${SECRET}` }))
				.toEqual({ action: 'allow' });
		});

		it('rejects requests with wrong bearer token', async () => {
			const result = await authCheck({ pathname: '/api/suggestions', secret: SECRET, cookie: undefined, authHeader: 'Bearer wrong' });
			expect(result.action).toBe('deny');
		});
	});

	describe('unauthenticated requests', () => {
		it('returns 401 for API routes', async () => {
			expect(await authCheck({ pathname: '/api/suggestions', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'deny', status: 401 });
		});

		it('returns 401 for nested API routes', async () => {
			expect(await authCheck({ pathname: '/api/projects/123', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'deny', status: 401 });
		});

		it('redirects to /login for page routes', async () => {
			expect(await authCheck({ pathname: '/', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'deny', status: 302, location: '/login' });
		});

		it('redirects /review to /login', async () => {
			expect(await authCheck({ pathname: '/review', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'deny', status: 302, location: '/login' });
		});

		it('redirects /settings to /login', async () => {
			expect(await authCheck({ pathname: '/settings', secret: SECRET, cookie: undefined, authHeader: null }))
				.toEqual({ action: 'deny', status: 302, location: '/login' });
		});
	});
});
