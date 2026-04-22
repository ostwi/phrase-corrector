import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getProject, renameProject, updateProject, deleteProject } from '$lib/server/queries.js';

export const PATCH: RequestHandler = async ({ params, request, platform }) => {
	const db = await getDB(platform);
	const project = await getProject(db, params.id);
	if (!project) throw error(404, 'Project not found');

	const body = await request.json();
	const { id: newId, name, phrase_project_id } = body as { id?: string; name?: string; phrase_project_id?: string | null };

	if (newId !== undefined && newId !== params.id) {
		if (!/^[a-z0-9-]+$/.test(newId)) throw error(400, 'Invalid project ID (lowercase letters, numbers, hyphens only)');
		const existing = await getProject(db, newId);
		if (existing) throw error(409, `Project "${newId}" already exists`);
		await renameProject(db, params.id, newId);
	}

	const effectiveId = newId ?? params.id;
	const patch: Record<string, string | null> = {};
	if (name !== undefined) patch.name = name;
	if (phrase_project_id !== undefined) patch.phrase_project_id = phrase_project_id;

	await updateProject(db, effectiveId, patch);
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ params, platform }) => {
	const db = await getDB(platform);
	const project = await getProject(db, params.id);
	if (!project) throw error(404, 'Project not found');

	await deleteProject(db, params.id);
	return json({ ok: true });
};
