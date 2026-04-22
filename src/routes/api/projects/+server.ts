import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAllProjectsWithLocales, createProject } from '$lib/server/queries.js';

export const GET: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);
	return json(await getAllProjectsWithLocales(db));
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const db = await getDB(platform);
	const body = await request.json();
	const { id, name, phrase_project_id } = body as {
		id: string;
		name: string;
		phrase_project_id?: string;
	};

	if (!id || !name) {
		throw error(400, 'ID and name are required');
	}

	if (!/^[a-z0-9-]+$/.test(id)) {
		throw error(400, 'ID must be lowercase alphanumeric with hyphens only');
	}

	try {
		await createProject(db, id, name, phrase_project_id);
	} catch {
		throw error(409, 'Project with this ID already exists');
	}

	return json({ ok: true });
};
