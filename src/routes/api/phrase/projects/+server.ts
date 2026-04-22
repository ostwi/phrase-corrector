import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';

export const GET: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);
	const client = await createPhraseClient(db);
	if (!client) throw error(400, 'API token not configured');

	try {
		const projects = await client.listProjects();
		return json(projects);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to fetch projects';
		throw error(502, message);
	}
};
