import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { syncExplicit } from '$lib/server/phrase.js';
import type { PushRequest, PushSource } from '$lib/types.js';

const VALID_SOURCES: PushSource[] = ['suggested_target', 'final_target', 'current_target', 'en'];

export const POST: RequestHandler = async ({ request, platform }) => {
	const db = await getDB(platform);
	const body = (await request.json()) as Partial<PushRequest>;

	if (!body.project) throw error(400, 'project is required');
	if (!body.source || !VALID_SOURCES.includes(body.source)) {
		throw error(400, `source must be one of: ${VALID_SOURCES.join(', ')}`);
	}
	if (!Array.isArray(body.items) || body.items.length === 0) {
		throw error(400, 'items must be a non-empty array');
	}

	for (const item of body.items) {
		if (!item || typeof item.language !== 'string' || typeof item.key !== 'string') {
			throw error(400, 'each item must have { language, key } strings');
		}
	}

	try {
		const result = await syncExplicit(db, body.project, body.source, body.items);
		const status = result.aborted ? 503 : result.errors.length > 0 ? 207 : 200;
		return json(result, { status });
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Push failed';
		throw error(400, message);
	}
};
