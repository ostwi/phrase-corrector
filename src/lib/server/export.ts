import type Database from 'better-sqlite3';
import { SCHEMA_STATEMENTS } from './db.js';

const ALL_TABLES = ['projects', 'project_locales', 'suggestions', 'settings', 'login_attempts'] as const;
const DATA_TABLES: readonly string[] = ['projects', 'project_locales', 'suggestions', 'settings'];

function sqlLiteral(value: unknown): string {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
	if (typeof value === 'bigint') return value.toString();
	if (typeof value === 'boolean') return value ? '1' : '0';
	if (value instanceof ArrayBuffer || value instanceof Uint8Array) {
		const bytes = value instanceof Uint8Array ? value : new Uint8Array(value);
		let hex = '';
		for (const b of bytes) hex += b.toString(16).padStart(2, '0');
		return `X'${hex}'`;
	}
	return `'${String(value).replace(/'/g, "''")}'`;
}

function normalizeSchemaStatement(sql: string): string {
	return sql.replace(/\s+/g, ' ').trim() + ';';
}

export function exportDump(db: Database.Database): string {
	const lines: string[] = [];
	const now = new Date().toISOString();

	lines.push(`-- Phrase Corrector database snapshot`);
	lines.push(`-- Generated: ${now}`);
	lines.push(`-- Restore with: sqlite3 <path-to-db> < <this-file>.sql`);
	lines.push('');
	lines.push('PRAGMA foreign_keys = OFF;');
	lines.push('BEGIN TRANSACTION;');
	lines.push('');

	for (const table of ALL_TABLES) {
		lines.push(`DROP TABLE IF EXISTS ${table};`);
	}
	lines.push('');

	for (const stmt of SCHEMA_STATEMENTS) {
		lines.push(normalizeSchemaStatement(stmt));
	}
	lines.push('');

	for (const table of DATA_TABLES) {
		const rows = db.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
		if (rows.length === 0) continue;

		lines.push(`-- ${table} (${rows.length} row${rows.length === 1 ? '' : 's'})`);
		const columns = Object.keys(rows[0]);
		const colList = columns.map((c) => `"${c}"`).join(', ');

		for (const row of rows) {
			const values = columns.map((c) => sqlLiteral(row[c])).join(', ');
			lines.push(`INSERT INTO ${table} (${colList}) VALUES (${values});`);
		}
		lines.push('');
	}

	lines.push('COMMIT;');
	lines.push('PRAGMA foreign_keys = ON;');
	lines.push('');

	return lines.join('\n');
}
