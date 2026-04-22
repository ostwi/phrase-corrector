import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAllSettings, setSetting } from '$lib/server/queries.js';

export const GET: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);
	return json(await getAllSettings(db));
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const db = await getDB(platform);
	const body = await request.json();
	const entries = body as Record<string, string>;

	for (const [key, value] of Object.entries(entries)) {
		await setSetting(db, key, value);
	}

	return json({ ok: true });
};
