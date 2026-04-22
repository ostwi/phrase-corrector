import type { PageServerLoad } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getSuggestions, getStats } from '$lib/server/queries.js';
import type { SuggestionStatus } from '$lib/types.js';

export const load: PageServerLoad = async ({ url, platform }) => {
	const db = await getDB(platform);
	const project = url.searchParams.get('project') ?? undefined;
	const language = url.searchParams.get('language') ?? undefined;
	const status = (url.searchParams.get('status') ?? 'all') as SuggestionStatus | 'all';
	const search = url.searchParams.get('search') ?? '';
	const page = parseInt(url.searchParams.get('page') ?? '1', 10);

	const result = await getSuggestions(db, { project, language, status, search, page, per_page: 15 });
	const stats = await getStats(db, project, language);

	return {
		suggestions: result.items,
		total: result.total,
		page,
		status,
		search,
		stats,
		project,
		language
	};
};
