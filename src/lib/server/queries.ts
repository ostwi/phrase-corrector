import type {
	Suggestion, SuggestionFilters, SuggestionImport, DashboardStats,
	Project, ProjectLocale, ProjectWithLocales
} from '../types.js';

type SqlParam = string | number | null;

// ─── Helpers ────────────────────────────────────────────────

function escapeLike(s: string): string {
	return s.replace(/[%_\\]/g, '\\$&');
}

const ALLOWED_SUGGESTION_FIELDS = new Set([
	'status', 'final_target', 'edited_at', 'synced_at', 'phrase_key_id', 'phrase_translation_id'
]);

const ALLOWED_PROJECT_FIELDS = new Set(['name', 'phrase_project_id']);

// D1 batch has a practical limit on statements per call — chunk large imports.
const BATCH_CHUNK_SIZE = 100;

function chunk<T>(items: T[], size: number): T[][] {
	const out: T[][] = [];
	for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
	return out;
}

// ─── Suggestions ────────────────────────────────────────────

export async function getSuggestions(
	db: D1Database,
	filters: SuggestionFilters = {}
): Promise<{ items: Suggestion[]; total: number }> {
	const { status = 'all', search = '', page = 1, per_page = 20, synced = 'all', project, language } = filters;

	const conditions: string[] = [];
	const params: SqlParam[] = [];

	if (project) {
		conditions.push('project = ?');
		params.push(project);
	}
	if (language) {
		conditions.push('language = ?');
		params.push(language);
	}
	if (status !== 'all') {
		conditions.push('status = ?');
		params.push(status);
	}
	if (search) {
		conditions.push("(key LIKE ? ESCAPE '\\' OR issue LIKE ? ESCAPE '\\' OR en LIKE ? ESCAPE '\\')");
		const s = `%${escapeLike(search)}%`;
		params.push(s, s, s);
	}
	if (synced === 'yes') {
		conditions.push('synced_at IS NOT NULL');
	} else if (synced === 'no') {
		conditions.push('synced_at IS NULL');
	}

	const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

	const countRow = await db.prepare(`SELECT COUNT(*) as count FROM suggestions ${where}`)
		.bind(...params).first<{ count: number }>();
	const total = countRow?.count ?? 0;

	const offset = (page - 1) * per_page;
	const itemsResult = await db.prepare(
		`SELECT * FROM suggestions ${where} ORDER BY id ASC LIMIT ? OFFSET ?`
	).bind(...params, per_page, offset).all<Suggestion>();

	return { items: itemsResult.results, total };
}

export async function getSuggestionById(db: D1Database, id: number): Promise<Suggestion | null> {
	return (await db.prepare('SELECT * FROM suggestions WHERE id = ?').bind(id).first<Suggestion>()) ?? null;
}

export async function getSuggestionByKey(
	db: D1Database,
	project: string,
	language: string,
	key: string
): Promise<Suggestion | null> {
	return (await db.prepare(
		'SELECT * FROM suggestions WHERE project = ? AND language = ? AND key = ?'
	).bind(project, language, key).first<Suggestion>()) ?? null;
}

export async function getSuggestionsForKeys(
	db: D1Database,
	project: string,
	keys: string[]
): Promise<Suggestion[]> {
	if (keys.length === 0) return [];
	const placeholders = keys.map(() => '?').join(',');
	const result = await db.prepare(
		`SELECT * FROM suggestions WHERE project = ? AND key IN (${placeholders})`
	).bind(project, ...keys).all<Suggestion>();
	return result.results;
}

export async function searchSuggestionKeys(
	db: D1Database,
	project: string,
	query: string,
	limit = 50
): Promise<string[]> {
	const s = `%${escapeLike(query)}%`;
	const result = await db.prepare(
		`SELECT DISTINCT key FROM suggestions WHERE project = ? AND key LIKE ? ESCAPE '\\' ORDER BY key ASC LIMIT ?`
	).bind(project, s, limit).all<{ key: string }>();
	return result.results.map((r) => r.key);
}

export async function updateSuggestion(
	db: D1Database,
	id: number,
	patch: Record<string, string | null>
): Promise<void> {
	const sets: string[] = [];
	const params: SqlParam[] = [];

	for (const [key, value] of Object.entries(patch)) {
		if (value !== undefined && ALLOWED_SUGGESTION_FIELDS.has(key)) {
			sets.push(`${key} = ?`);
			params.push(value);
		}
	}

	if (sets.length > 0) {
		params.push(id);
		await db.prepare(`UPDATE suggestions SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
	}
}

export async function bulkUpdateStatus(
	db: D1Database,
	ids: number[],
	status: 'accepted' | 'declined'
): Promise<number> {
	const placeholders = ids.map(() => '?').join(',');

	if (status === 'accepted') {
		const result = await db.prepare(
			`UPDATE suggestions SET status = 'accepted', final_target = suggested_target WHERE id IN (${placeholders}) AND status != 'accepted'`
		).bind(...ids).run();
		return result.meta.changes ?? 0;
	}

	const result = await db.prepare(
		`UPDATE suggestions SET status = ? WHERE id IN (${placeholders})`
	).bind(status, ...ids).run();
	return result.meta.changes ?? 0;
}

export async function importSuggestions(
	db: D1Database,
	data: SuggestionImport[],
	project: string,
	language: string
): Promise<number> {
	if (data.length === 0) return 0;

	const sql = `INSERT OR IGNORE INTO suggestions (project, language, key, en, current_target, issue, suggested_target) VALUES (?, ?, ?, ?, ?, ?, ?)`;
	let changes = 0;

	for (const batch of chunk(data, BATCH_CHUNK_SIZE)) {
		const stmts = batch.map((item) =>
			db.prepare(sql).bind(project, language, item.key, item.en, item.current, item.issue, item.suggested)
		);
		const results = await db.batch(stmts);
		for (const r of results) {
			changes += r.meta.changes ?? 0;
		}
	}

	return changes;
}

export async function getStats(db: D1Database, project?: string, language?: string): Promise<DashboardStats> {
	const conditions: string[] = [];
	const params: SqlParam[] = [];

	if (project) {
		conditions.push('project = ?');
		params.push(project);
	}
	if (language) {
		conditions.push('language = ?');
		params.push(language);
	}

	const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

	const rowsResult = await db.prepare(
		`SELECT status, COUNT(*) as count FROM suggestions ${where} GROUP BY status`
	).bind(...params).all<{ status: string; count: number }>();

	const syncedWhere = where ? `${where} AND synced_at IS NOT NULL` : 'WHERE synced_at IS NOT NULL';
	const syncedRow = await db.prepare(
		`SELECT COUNT(*) as count FROM suggestions ${syncedWhere}`
	).bind(...params).first<{ count: number }>();

	const stats: DashboardStats = { total: 0, pending: 0, accepted: 0, declined: 0, synced: syncedRow?.count ?? 0 };

	for (const row of rowsResult.results) {
		stats.total += row.count;
		if (row.status === 'pending') stats.pending = row.count;
		if (row.status === 'accepted') stats.accepted = row.count;
		if (row.status === 'declined') stats.declined = row.count;
	}

	return stats;
}

export async function getTotalCount(db: D1Database, project?: string, language?: string): Promise<number> {
	const conditions: string[] = [];
	const params: SqlParam[] = [];

	if (project) {
		conditions.push('project = ?');
		params.push(project);
	}
	if (language) {
		conditions.push('language = ?');
		params.push(language);
	}

	const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
	const row = await db.prepare(`SELECT COUNT(*) as count FROM suggestions ${where}`)
		.bind(...params).first<{ count: number }>();
	return row?.count ?? 0;
}

export async function getAcceptedUnsynced(db: D1Database, project: string, language: string): Promise<Suggestion[]> {
	const result = await db.prepare(
		`SELECT * FROM suggestions WHERE status = 'accepted' AND synced_at IS NULL AND project = ? AND language = ? ORDER BY id ASC`
	).bind(project, language).all<Suggestion>();
	return result.results;
}

export async function getAcceptedForExport(
	db: D1Database,
	project: string,
	language: string
): Promise<{ key: string; value: string }[]> {
	const result = await db.prepare(
		`SELECT key, COALESCE(final_target, suggested_target) AS value
		   FROM suggestions
		  WHERE project = ? AND language = ? AND status = 'accepted'
		  ORDER BY key ASC`
	).bind(project, language).all<{ key: string; value: string }>();
	return result.results;
}

export async function markSynced(db: D1Database, id: number, phraseKeyId: string, phraseTranslationId: string): Promise<void> {
	await db.prepare(
		`UPDATE suggestions SET synced_at = datetime('now'), phrase_key_id = ?, phrase_translation_id = ? WHERE id = ?`
	).bind(phraseKeyId, phraseTranslationId, id).run();
}

export async function clearSuggestions(
	db: D1Database,
	project: string,
	language?: string
): Promise<number> {
	const sql = language
		? 'DELETE FROM suggestions WHERE project = ? AND language = ?'
		: 'DELETE FROM suggestions WHERE project = ?';
	const params: SqlParam[] = language ? [project, language] : [project];
	const result = await db.prepare(sql).bind(...params).run();
	return result.meta.changes ?? 0;
}

export async function resetAllStatuses(db: D1Database, project?: string, language?: string): Promise<void> {
	const conditions: string[] = [];
	const params: SqlParam[] = [];

	if (project) {
		conditions.push('project = ?');
		params.push(project);
	}
	if (language) {
		conditions.push('language = ?');
		params.push(language);
	}

	const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

	await db.prepare(
		`UPDATE suggestions SET status = 'pending', final_target = NULL, edited_at = NULL, synced_at = NULL, phrase_key_id = NULL, phrase_translation_id = NULL ${where}`
	).bind(...params).run();
}

// ─── Settings ───────────────────────────────────────────────

export async function getSetting(db: D1Database, key: string): Promise<string | null> {
	const row = await db.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first<{ value: string }>();
	return row?.value ?? null;
}

export async function setSetting(db: D1Database, key: string, value: string): Promise<void> {
	await db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').bind(key, value).run();
}

export async function getAllSettings(db: D1Database): Promise<Record<string, string>> {
	const result = await db.prepare('SELECT key, value FROM settings').all<{ key: string; value: string }>();
	const out: Record<string, string> = {};
	for (const row of result.results) {
		out[row.key] = row.value;
	}
	return out;
}

// ─── Projects ───────────────────────────────────────────────

export async function getProjects(db: D1Database): Promise<Project[]> {
	const result = await db.prepare('SELECT * FROM projects ORDER BY created_at ASC').all<Project>();
	return result.results;
}

export async function getProject(db: D1Database, id: string): Promise<Project | null> {
	return (await db.prepare('SELECT * FROM projects WHERE id = ?').bind(id).first<Project>()) ?? null;
}

export async function ensureProject(db: D1Database, id: string, name: string): Promise<void> {
	await db.prepare(
		'INSERT OR IGNORE INTO projects (id, name) VALUES (?, ?)'
	).bind(id, name).run();
}

export async function renameProject(db: D1Database, oldId: string, newId: string): Promise<void> {
	await db.batch([
		db.prepare('UPDATE suggestions SET project = ? WHERE project = ?').bind(newId, oldId),
		db.prepare('UPDATE project_locales SET project_id = ? WHERE project_id = ?').bind(newId, oldId),
		db.prepare('UPDATE projects SET id = ? WHERE id = ?').bind(newId, oldId)
	]);
}

export async function updateProject(db: D1Database, id: string, patch: Record<string, string | null>): Promise<void> {
	const sets: string[] = [];
	const params: SqlParam[] = [];

	for (const [key, value] of Object.entries(patch)) {
		if (value !== undefined && ALLOWED_PROJECT_FIELDS.has(key)) {
			sets.push(`${key} = ?`);
			params.push(value);
		}
	}

	if (sets.length > 0) {
		params.push(id);
		await db.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`).bind(...params).run();
	}
}

export async function deleteProject(db: D1Database, id: string): Promise<void> {
	await db.batch([
		db.prepare('DELETE FROM suggestions WHERE project = ?').bind(id),
		db.prepare('DELETE FROM project_locales WHERE project_id = ?').bind(id),
		db.prepare('DELETE FROM projects WHERE id = ?').bind(id)
	]);
}

// ─── Project Locales ────────────────────────────────────────

export async function getProjectLocales(db: D1Database, projectId: string): Promise<ProjectLocale[]> {
	const result = await db.prepare(
		'SELECT * FROM project_locales WHERE project_id = ? ORDER BY language ASC'
	).bind(projectId).all<ProjectLocale>();
	return result.results;
}

export async function setProjectLocale(db: D1Database, projectId: string, language: string, phraseLocaleId?: string): Promise<void> {
	// If phraseLocaleId is undefined, preserve any existing mapping via COALESCE —
	// importing a file should not wipe out a previously-configured Phrase locale.
	if (phraseLocaleId === undefined) {
		await db.prepare(
			`INSERT INTO project_locales (project_id, language, phrase_locale_id)
			 VALUES (?, ?, NULL)
			 ON CONFLICT(project_id, language) DO NOTHING`
		).bind(projectId, language).run();
		return;
	}
	await db.prepare(
		'INSERT OR REPLACE INTO project_locales (project_id, language, phrase_locale_id) VALUES (?, ?, ?)'
	).bind(projectId, language, phraseLocaleId).run();
}

export async function removeProjectLocale(db: D1Database, projectId: string, language: string): Promise<void> {
	await db.batch([
		db.prepare('DELETE FROM suggestions WHERE project = ? AND language = ?').bind(projectId, language),
		db.prepare('DELETE FROM project_locales WHERE project_id = ? AND language = ?').bind(projectId, language)
	]);
}

export async function getAllProjectsWithLocales(db: D1Database): Promise<ProjectWithLocales[]> {
	const [projects, allLocalesResult] = await Promise.all([
		getProjects(db),
		db.prepare('SELECT * FROM project_locales ORDER BY language ASC').all<ProjectLocale>()
	]);

	return projects.map((p) => ({
		...p,
		locales: allLocalesResult.results.filter((l) => l.project_id === p.id)
	}));
}

// ─── Rate Limiting ─────────────────────────────────────────

export async function getLoginAttempts(db: D1Database, ip: string): Promise<{ attempts: number; first_attempt_at: string } | null> {
	return (await db.prepare('SELECT attempts, first_attempt_at FROM login_attempts WHERE ip = ?')
		.bind(ip).first<{ attempts: number; first_attempt_at: string }>()) ?? null;
}

export async function recordFailedLogin(db: D1Database, ip: string): Promise<void> {
	await db.prepare(
		`INSERT INTO login_attempts (ip, attempts, first_attempt_at)
		 VALUES (?, 1, datetime('now'))
		 ON CONFLICT(ip) DO UPDATE SET attempts = attempts + 1`
	).bind(ip).run();
}

export async function clearLoginAttempts(db: D1Database, ip: string): Promise<void> {
	await db.prepare('DELETE FROM login_attempts WHERE ip = ?').bind(ip).run();
}
