import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';

export const POST: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);
	const client = await createPhraseClient(db);
	if (!client) throw error(400, 'API token not configured');

	const ok = await client.testConnection();
	return json({ connected: ok });
};
