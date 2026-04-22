import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { ensureSchema } from './db.js';

let dbInstance: Database.Database | null = null;

function openDatabase(): Database.Database {
	const dbPath = resolve(process.env.DB_PATH ?? './data/db.sqlite');
	mkdirSync(dirname(dbPath), { recursive: true });
	const db = new Database(dbPath);
	db.pragma('journal_mode = WAL');
	db.pragma('foreign_keys = ON');
	ensureSchema(db);
	return db;
}

export function getDB(_platform?: unknown): Database.Database {
	if (!dbInstance) dbInstance = openDatabase();
	return dbInstance;
}
