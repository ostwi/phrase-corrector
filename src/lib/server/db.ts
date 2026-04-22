import type Database from 'better-sqlite3';

export const SCHEMA_STATEMENTS = [
	`CREATE TABLE IF NOT EXISTS projects (
		id TEXT PRIMARY KEY,
		name TEXT NOT NULL,
		phrase_project_id TEXT,
		created_at TEXT NOT NULL DEFAULT (datetime('now'))
	)`,
	`CREATE TABLE IF NOT EXISTS project_locales (
		project_id TEXT NOT NULL,
		language TEXT NOT NULL,
		phrase_locale_id TEXT,
		PRIMARY KEY (project_id, language),
		FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
	)`,
	`CREATE TABLE IF NOT EXISTS suggestions (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		project TEXT NOT NULL DEFAULT 'default',
		language TEXT NOT NULL DEFAULT 'pl',
		key TEXT NOT NULL,
		en TEXT NOT NULL,
		current_target TEXT NOT NULL,
		issue TEXT NOT NULL,
		suggested_target TEXT NOT NULL,
		status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
		final_target TEXT,
		edited_at TEXT,
		synced_at TEXT,
		phrase_key_id TEXT,
		phrase_translation_id TEXT,
		created_at TEXT NOT NULL DEFAULT (datetime('now')),
		UNIQUE(project, language, key)
	)`,
	`CREATE TABLE IF NOT EXISTS settings (
		key TEXT PRIMARY KEY,
		value TEXT NOT NULL
	)`,
	`CREATE TABLE IF NOT EXISTS login_attempts (
		ip TEXT PRIMARY KEY,
		attempts INTEGER NOT NULL DEFAULT 0,
		first_attempt_at TEXT NOT NULL DEFAULT (datetime('now'))
	)`
];

let initialized = false;

export function ensureSchema(db: Database.Database): void {
	if (initialized) return;
	const apply = db.transaction(() => {
		for (const sql of SCHEMA_STATEMENTS) db.prepare(sql).run();
	});
	apply();
	initialized = true;
}
