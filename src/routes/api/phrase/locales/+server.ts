import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';

export const GET: RequestHandler = async ({ url, platform }) => {
	const db = await getDB(platform);
	const client = await createPhraseClient(db);
	if (!client) throw error(400, 'API token not configured');

	const phraseProjectId = url.searchParams.get('phrase_project_id');
	if (!phraseProjectId) throw error(400, 'phrase_project_id query param required');

	try {
		const locales = await client.listLocales(phraseProjectId);
		return json(locales);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to fetch locales';
		throw error(502, message);
	}
};
