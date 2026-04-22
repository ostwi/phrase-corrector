import type { PageServerLoad } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAllSettings, getAllProjectsWithLocales } from '$lib/server/queries.js';

export const load: PageServerLoad = async ({ platform }) => {
	const db = await getDB(platform);
	const settings = await getAllSettings(db);
	const projects = await getAllProjectsWithLocales(db);

	return { settings, projects };
};
