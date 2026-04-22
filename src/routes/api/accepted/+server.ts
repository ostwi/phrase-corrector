import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { getAcceptedForExport } from '$lib/server/queries.js';

export const GET: RequestHandler = async ({ url, platform }) => {
	const db = getDB(platform);
	const project = url.searchParams.get('project');
	const language = url.searchParams.get('language');

	if (!project || !language) {
		throw error(400, 'project and language query params are required');
	}

	const rows = await getAcceptedForExport(db, project, language);

	const out: Record<string, string> = {};
	for (const r of rows) out[r.key] = r.value;

	const filename = `${project}_${language}_accepted.json`;
	return new Response(JSON.stringify(out, null, 2), {
		status: 200,
		headers: {
			'Content-Type': 'application/json; charset=utf-8',
			'Content-Disposition': `attachment; filename="${filename}"`,
			'Cache-Control': 'no-store'
		}
	});
};
