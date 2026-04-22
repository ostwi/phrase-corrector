import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getLoginAttempts, recordFailedLogin, clearLoginAttempts } from '$lib/server/queries.js';
import { deriveSessionToken } from '$lib/server/auth.js';

const MAX_ATTEMPTS = 5;
const WINDOW_MINUTES = 15;

export const POST: RequestHandler = async ({ request, cookies, getClientAddress, platform }) => {
	const secret = platform?.env.AUTH_SECRET;
	if (!secret) {
		throw error(500, 'AUTH_SECRET not configured');
	}

	const db = getDB(platform);
	let ip: string;
	try {
		ip = getClientAddress();
	} catch {
		ip = request.headers.get('X-Forwarded-For')?.split(',')[0].trim() ?? 'unknown';
	}

	// Check rate limit
	const record = await getLoginAttempts(db, ip);
	if (record && record.attempts >= MAX_ATTEMPTS) {
		const firstAttempt = new Date(record.first_attempt_at + 'Z');
		const windowEnd = new Date(firstAttempt.getTime() + WINDOW_MINUTES * 60 * 1000);
		if (new Date() < windowEnd) {
			throw error(429, 'Too many login attempts. Try again later.');
		}
		// Window expired, clear old record
		await clearLoginAttempts(db, ip);
	}

	const body = await request.json();
	const { password } = body as { password: string };

	if (!password || password !== secret) {
		await recordFailedLogin(db, ip);
		throw error(401, 'Invalid password');
	}

	// Success: clear attempts and set hashed session cookie
	await clearLoginAttempts(db, ip);
	const token = await deriveSessionToken(secret);
	cookies.set('__session', token, {
		path: '/',
		httpOnly: true,
		secure: true,
		sameSite: 'strict',
		maxAge: 60 * 60 * 24 * 7 // 7 days
	});

	return json({ ok: true });
};
