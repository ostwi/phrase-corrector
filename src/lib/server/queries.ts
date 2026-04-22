import type Database from 'better-sqlite3';
import type {
	Suggestion, SuggestionFilters, SuggestionImport, DashboardStats,
	Project, ProjectLocale, ProjectWithLocales
} from '../types.js';

type SqlParam = string | number | null | bigint;

// ─── Helpers ────────────────────────────────────────────────

function escapeLike(s: string): string {
	return s.replace(/[%_\\]/g, '\\$&');
}

const ALLOWED_SUGGESTION_FIELDS = new Set([
	'status', 'final_target', 'edited_at', 'synced_at', 'phrase_key_id', 'phrase_translation_id'
]);

const ALLOWED_PROJECT_FIELDS = new Set(['name', 'phrase_project_id']);

// ─── Suggestions ────────────────────────────────────────────

export function getSuggestions(
	db: Database.Database,
	filters: SuggestionFilters = {}
): { items: Suggestion[]; total: number } {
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

	const countRow = db.prepare(`SELECT COUNT(*) as count FROM suggestions ${where}`).get(...params) as { count: number } | undefined;
	const total = countRow?.count ?? 0;

	const offset = (page - 1) * per_page;
	const items = db.prepare(
		`SELECT * FROM suggestions ${where} ORDER BY id ASC LIMIT ? OFFSET ?`
	).all(...params, per_page, offset) as Suggestion[];

	return { items, total };
}

export function getSuggestionById(db: Database.Database, id: number): Suggestion | null {
	return (db.prepare('SELECT * FROM suggestions WHERE id = ?').get(id) as Suggestion | undefined) ?? null;
}

export function getSuggestionByKey(
	db: Database.Database,
	project: string,
	language: string,
	key: string
): Suggestion | null {
	return (db.prepare(
		'SELECT * FROM suggestions WHERE project = ? AND language = ? AND key = ?'
	).get(project, language, key) as Suggestion | undefined) ?? null;
}

export function getSuggestionsForKeys(
	db: Database.Database,
	project: string,
	keys: string[]
): Suggestion[] {
	if (keys.length === 0) return [];
	const placeholders = keys.map(() => '?').join(',');
	return db.prepare(
		`SELECT * FROM suggestions WHERE project = ? AND key IN (${placeholders})`
	).all(project, ...keys) as Suggestion[];
}

export function searchSuggestionKeys(
	db: Database.Database,
	project: string,
	query: string,
	limit = 50
): string[] {
	const s = `%${escapeLike(query)}%`;
	const rows = db.prepare(
		`SELECT DISTINCT key FROM suggestions WHERE project = ? AND key LIKE ? ESCAPE '\\' ORDER BY key ASC LIMIT ?`
	).all(project, s, limit) as { key: string }[];
	return rows.map((r) => r.key);
}

export function updateSuggestion(
	db: Database.Database,
	id: number,
	patch: Record<string, string | null>
): void {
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
		db.prepare(`UPDATE suggestions SET ${sets.join(', ')} WHERE id = ?`).run(...params);
	}
}

export function bulkUpdateStatus(
	db: Database.Database,
	ids: number[],
	status: 'accepted' | 'declined'
): number {
	const placeholders = ids.map(() => '?').join(',');

	if (status === 'accepted') {
		const result = db.prepare(
			`UPDATE suggestions SET status = 'accepted', final_target = suggested_target WHERE id IN (${placeholders}) AND status != 'accepted'`
		).run(...ids);
		return result.changes;
	}

	const result = db.prepare(
		`UPDATE suggestions SET status = ? WHERE id IN (${placeholders})`
	).run(status, ...ids);
	return result.changes;
}

export function importSuggestions(
	db: Database.Database,
	data: SuggestionImport[],
	project: string,
	language: string
): number {
	const insert = db.prepare(
		`INSERT OR IGNORE INTO suggestions (project, language, key, en, current_target, issue, suggested_target) VALUES (?, ?, ?, ?, ?, ?, ?)`
	);

	const tx = db.transaction((items: SuggestionImport[]) => {
		let changes = 0;
		for (const item of items) {
			const r = insert.run(project, language, item.key, item.en, item.current, item.issue, item.suggested);
			changes += r.changes;
		}
		return changes;
	});

	return tx(data);
}

export function getStats(db: Database.Database, project?: string, language?: string): DashboardStats {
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

	const rows = db.prepare(
		`SELECT status, COUNT(*) as count FROM suggestions ${where} GROUP BY status`
	).all(...params) as { status: string; count: number }[];

	const syncedWhere = where ? `${where} AND synced_at IS NOT NULL` : 'WHERE synced_at IS NOT NULL';
	const syncedRow = db.prepare(
		`SELECT COUNT(*) as count FROM suggestions ${syncedWhere}`
	).get(...params) as { count: number } | undefined;

	const stats: DashboardStats = { total: 0, pending: 0, accepted: 0, declined: 0, synced: syncedRow?.count ?? 0 };

	for (const row of rows) {
		stats.total += row.count;
		if (row.status === 'pending') stats.pending = row.count;
		if (row.status === 'accepted') stats.accepted = row.count;
		if (row.status === 'declined') stats.declined = row.count;
	}

	return stats;
}

export function getTotalCount(db: Database.Database, project?: string, language?: string): number {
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
	const row = db.prepare(`SELECT COUNT(*) as count FROM suggestions ${where}`).get(...params) as { count: number } | undefined;
	return row?.count ?? 0;
}

export function getAcceptedUnsynced(db: Database.Database, project: string, language: string): Suggestion[] {
	return db.prepare(
		`SELECT * FROM suggestions WHERE status = 'accepted' AND synced_at IS NULL AND project = ? AND language = ? ORDER BY id ASC`
	).all(project, language) as Suggestion[];
}

export function markSynced(db: Database.Database, id: number, phraseKeyId: string, phraseTranslationId: string): void {
	db.prepare(
		`UPDATE suggestions SET synced_at = datetime('now'), phrase_key_id = ?, phrase_translation_id = ? WHERE id = ?`
	).run(phraseKeyId, phraseTranslationId, id);
}

export function clearSuggestions(
	db: Database.Database,
	project: string,
	language?: string
): number {
	const sql = language
		? 'DELETE FROM suggestions WHERE project = ? AND language = ?'
		: 'DELETE FROM suggestions WHERE project = ?';
	const params: SqlParam[] = language ? [project, language] : [project];
	return db.prepare(sql).run(...params).changes;
}

export function resetAllStatuses(db: Database.Database, project?: string, language?: string): void {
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

	db.prepare(
		`UPDATE suggestions SET status = 'pending', final_target = NULL, edited_at = NULL, synced_at = NULL, phrase_key_id = NULL, phrase_translation_id = NULL ${where}`
	).run(...params);
}

// ─── Settings ───────────────────────────────────────────────

export function getSetting(db: Database.Database, key: string): string | null {
	const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
	return row?.value ?? null;
}

export function setSetting(db: Database.Database, key: string, value: string): void {
	db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
}

export function getAllSettings(db: Database.Database): Record<string, string> {
	const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
	const result: Record<string, string> = {};
	for (const row of rows) {
		result[row.key] = row.value;
	}
	return result;
}

// ─── Projects ───────────────────────────────────────────────

export function getProjects(db: Database.Database): Project[] {
	return db.prepare('SELECT * FROM projects ORDER BY created_at ASC').all() as Project[];
}

export function getProject(db: Database.Database, id: string): Project | null {
	return (db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Project | undefined) ?? null;
}

export function createProject(db: Database.Database, id: string, name: string, phraseProjectId?: string): void {
	db.prepare(
		'INSERT INTO projects (id, name, phrase_project_id) VALUES (?, ?, ?)'
	).run(id, name, phraseProjectId ?? null);
}

export function renameProject(db: Database.Database, oldId: string, newId: string): void {
	const updateSuggestions = db.prepare('UPDATE suggestions SET project = ? WHERE project = ?');
	const updateLocales = db.prepare('UPDATE project_locales SET project_id = ? WHERE project_id = ?');
	const updateProjects = db.prepare('UPDATE projects SET id = ? WHERE id = ?');

	db.transaction(() => {
		updateSuggestions.run(newId, oldId);
		updateLocales.run(newId, oldId);
		updateProjects.run(newId, oldId);
	})();
}

export function updateProject(db: Database.Database, id: string, patch: Record<string, string | null>): void {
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
		db.prepare(`UPDATE projects SET ${sets.join(', ')} WHERE id = ?`).run(...params);
	}
}

export function deleteProject(db: Database.Database, id: string): void {
	const deleteSuggestions = db.prepare('DELETE FROM suggestions WHERE project = ?');
	const deleteLocales = db.prepare('DELETE FROM project_locales WHERE project_id = ?');
	const deleteProjects = db.prepare('DELETE FROM projects WHERE id = ?');

	db.transaction(() => {
		deleteSuggestions.run(id);
		deleteLocales.run(id);
		deleteProjects.run(id);
	})();
}

// ─── Project Locales ────────────────────────────────────────

export function getProjectLocales(db: Database.Database, projectId: string): ProjectLocale[] {
	return db.prepare(
		'SELECT * FROM project_locales WHERE project_id = ? ORDER BY language ASC'
	).all(projectId) as ProjectLocale[];
}

export function setProjectLocale(db: Database.Database, projectId: string, language: string, phraseLocaleId?: string): void {
	db.prepare(
		'INSERT OR REPLACE INTO project_locales (project_id, language, phrase_locale_id) VALUES (?, ?, ?)'
	).run(projectId, language, phraseLocaleId ?? null);
}

export function removeProjectLocale(db: Database.Database, projectId: string, language: string): void {
	const deleteSuggestions = db.prepare('DELETE FROM suggestions WHERE project = ? AND language = ?');
	const deleteLocale = db.prepare('DELETE FROM project_locales WHERE project_id = ? AND language = ?');

	db.transaction(() => {
		deleteSuggestions.run(projectId, language);
		deleteLocale.run(projectId, language);
	})();
}

export function getAllProjectsWithLocales(db: Database.Database): ProjectWithLocales[] {
	const projects = getProjects(db);
	const allLocales = db.prepare('SELECT * FROM project_locales ORDER BY language ASC').all() as ProjectLocale[];

	return projects.map((p) => ({
		...p,
		locales: allLocales.filter((l) => l.project_id === p.id)
	}));
}

// ─── Rate Limiting ─────────────────────────────────────────

export function getLoginAttempts(db: Database.Database, ip: string): { attempts: number; first_attempt_at: string } | null {
	return (db.prepare('SELECT attempts, first_attempt_at FROM login_attempts WHERE ip = ?').get(ip) as { attempts: number; first_attempt_at: string } | undefined) ?? null;
}

export function recordFailedLogin(db: Database.Database, ip: string): void {
	db.prepare(
		`INSERT INTO login_attempts (ip, attempts, first_attempt_at)
		 VALUES (?, 1, datetime('now'))
		 ON CONFLICT(ip) DO UPDATE SET attempts = attempts + 1`
	).run(ip);
}

export function clearLoginAttempts(db: Database.Database, ip: string): void {
	db.prepare('DELETE FROM login_attempts WHERE ip = ?').run(ip);
}
