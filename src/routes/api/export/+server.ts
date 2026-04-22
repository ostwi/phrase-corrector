import { error } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getDB } from '$lib/server/get-db.js';
import { exportDump } from '$lib/server/export.js';

function timestamp(): string {
	const d = new Date();
	const pad = (n: number) => String(n).padStart(2, '0');
	return (
		`${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
		`-${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}`
	);
}

export const GET: RequestHandler = async ({ platform }) => {
	const db = await getDB(platform);

	try {
		const sql = await exportDump(db);
		const filename = `phrase-corrector-${timestamp()}.sql`;

		return new Response(sql, {
			status: 200,
			headers: {
				'Content-Type': 'application/sql; charset=utf-8',
				'Content-Disposition': `attachment; filename="${filename}"`,
				'Cache-Control': 'no-store'
			}
		});
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Export failed';
		throw error(500, message);
	}
};
