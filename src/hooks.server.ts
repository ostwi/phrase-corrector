import type { Handle } from '@sveltejs/kit';
import { deriveSessionToken } from '$lib/server/auth.js';

let cachedToken: { secret: string; token: string } | null = null;

async function getSessionToken(secret: string): Promise<string> {
	if (cachedToken && cachedToken.secret === secret) {
		return cachedToken.token;
	}
	const token = await deriveSessionToken(secret);
	cachedToken = { secret, token };
	return token;
}

export const handle: Handle = async ({ event, resolve }) => {
	const secret = event.platform?.env.AUTH_SECRET;

	if (!secret) {
		return resolve(event);
	}

	if (event.url.pathname === '/login' || event.url.pathname.startsWith('/api/auth/')) {
		return resolve(event);
	}

	const sessionToken = await getSessionToken(secret);

	const sessionCookie = event.cookies.get('__session');
	if (sessionCookie === sessionToken) {
		return resolve(event);
	}

	const authHeader = event.request.headers.get('Authorization');
	if (authHeader === `Bearer ${secret}`) {
		return resolve(event);
	}

	if (event.url.pathname.startsWith('/api/')) {
		return new Response('Unauthorized', { status: 401 });
	}

	return new Response(null, {
		status: 302,
		headers: { Location: '/login' }
	});
};
