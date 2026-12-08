import { mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const migrations = [
  new URL('../../database/schema.sql', import.meta.url),
  new URL('../../database/002-sessions.sql', import.meta.url),
];

// The callback runs synchronously so the write lock lasts only as long as the SQL work.
export function withWriteTransaction(db, write) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = write();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}

function migrate(db) {
  withWriteTransaction(db, () => {
    const { user_version: version } = db.prepare('PRAGMA user_version').get();
    if (version > migrations.length) {
      throw new Error('Database schema is newer than this application.');
    }
    for (const [index, migration] of migrations.entries()) {
      if (index < version) continue;
      db.exec(readFileSync(migration, 'utf8'));
      db.exec(`PRAGMA user_version = ${index + 1}`);
    }
  });
}

export function openDatabase(dbPath) {
  if (dbPath !== ':memory:') {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath, { timeout: 5000 });
  try {
    db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;');
    migrate(db);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
}
