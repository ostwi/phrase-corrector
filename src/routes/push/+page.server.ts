import type { PageServerLoad } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getSetting } from '$lib/server/queries.js';

export const load: PageServerLoad = async ({ platform }) => {
	const db = await getDB(platform);
	const apiToken = await getSetting(db, 'api_token');
	return {
		hasApiToken: !!apiToken
	};
};
