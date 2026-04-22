import { json, error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getProject, setProjectLocale, removeProjectLocale } from '$lib/server/queries.js';

export const POST: RequestHandler = async ({ params, request, platform }) => {
	const db = await getDB(platform);
	const project = await getProject(db, params.id);
	if (!project) throw error(404, 'Project not found');

	const body = await request.json();
	const { language, phrase_locale_id } = body as { language: string; phrase_locale_id?: string };

	if (!language) throw error(400, 'Language is required');

	await setProjectLocale(db, params.id, language, phrase_locale_id);
	return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ params, request, platform }) => {
	const db = await getDB(platform);
	const project = await getProject(db, params.id);
	if (!project) throw error(404, 'Project not found');

	const body = await request.json();
	const { language } = body as { language: string };

	if (!language) throw error(400, 'Language is required');

	await removeProjectLocale(db, params.id, language);
	return json({ ok: true });
};
