import type { LayoutServerLoad } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAllProjectsWithLocales } from '$lib/server/queries.js';

export const load: LayoutServerLoad = async ({ platform }) => {
	const db = await getDB(platform);
	const projects = await getAllProjectsWithLocales(db);
	return { projects };
};
