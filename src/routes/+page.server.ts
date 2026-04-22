import type { PageServerLoad } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getStats, getTotalCount } from '$lib/server/queries.js';

export const load: PageServerLoad = async ({ url, platform }) => {
	const db = await getDB(platform);
	const project = url.searchParams.get('project') ?? undefined;
	const language = url.searchParams.get('language') ?? undefined;

	const stats = await getStats(db, project, language);
	const hasData = (await getTotalCount(db, project, language)) > 0;

	return { stats, hasData, project, language };
};
