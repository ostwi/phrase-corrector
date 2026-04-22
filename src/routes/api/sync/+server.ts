import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { syncAccepted } from '$lib/server/phrase.js';

export const POST: RequestHandler = async ({ request, platform }) => {
	const db = await getDB(platform);
	const body = await request.json();
	const { project, language } = body as { project: string; language: string };

	if (!project || !language) {
		throw error(400, 'Project and language are required');
	}

	try {
		const result = await syncAccepted(db, project, language);

		const status = result.aborted ? 503
			: result.errors.length > 0 ? 207
			: 200;

		return json(result, { status });
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Sync failed';
		throw error(400, message);
	}
};
