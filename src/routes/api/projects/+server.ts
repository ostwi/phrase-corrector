import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAllProjectsWithLocales } from '$lib/server/queries.js';

export const GET: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);
	return json(await getAllProjectsWithLocales(db));
};
