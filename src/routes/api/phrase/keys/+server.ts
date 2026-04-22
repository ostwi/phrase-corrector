import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { createPhraseClient } from '$lib/server/phrase.js';
import { getProject, searchSuggestionKeys } from '$lib/server/queries.js';
import type { PhraseKeySearchResult } from '$lib/types.js';

export const GET: RequestHandler = async ({ url, platform }) => {
	const db = await getDB(platform);

	const projectId = url.searchParams.get('project_id');
	const q = (url.searchParams.get('q') ?? '').trim();
	const source = url.searchParams.get('source') ?? 'phrase';

	if (!projectId) throw error(400, 'project_id query param required');
	if (!q) return json({ phrase_project_id: '', keys: [] } satisfies PhraseKeySearchResult);

	const project = await getProject(db, projectId);
	if (!project) throw error(404, `Project "${projectId}" not found`);

	if (source === 'local') {
		const names = await searchSuggestionKeys(db, projectId, q, 50);
		return json({
			phrase_project_id: project.phrase_project_id ?? '',
			keys: names.map((name) => ({ id: name, name }))
		} satisfies PhraseKeySearchResult);
	}

	if (!project.phrase_project_id) {
		throw error(400, `Phrase project ID not configured for "${projectId}". Set it in Settings.`);
	}

	const client = await createPhraseClient(db);
	if (!client) throw error(400, 'API token not configured');

	try {
		const keys = await client.searchKeys(project.phrase_project_id, q, 50);
		return json({
			phrase_project_id: project.phrase_project_id,
			keys: keys.map((k) => ({ id: k.id, name: k.name }))
		} satisfies PhraseKeySearchResult);
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Failed to search Phrase keys';
		throw error(502, message);
	}
};
