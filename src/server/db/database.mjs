import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import Database from 'libsql';

const migrations = [
  '001-initial.sql',
  '002-handoffs.sql',
  '003-campus-services.sql',
  '004-community.sql',
  '005-groups.sql',
  '006-marketplace.sql',
  '007-academics.sql',
  '008-academic-connections.sql',
  '009-campus-life.sql',
  '010-multi-campus.sql',
  '011-google-identity.sql',
  '012-android.sql',
];

export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function migrate(db, remote = false) {
  if (remote) db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY)');
  const currentVersion = () =>
    remote
      ? db.prepare('SELECT coalesce(max(version),0) AS version FROM schema_migrations').get()
          .version
      : db.prepare('PRAGMA user_version').get().user_version;
  const version = currentVersion();
  if (version > migrations.length)
    throw Error('Database is newer than this edition of CampusHelp.');
  for (let i = version; i < migrations.length; i++) {
    const sql = readFileSync(new URL('./migrations/' + migrations[i], import.meta.url), 'utf8');
    transaction(db, () => {
      // Another serverless instance may have finished while this one waited.
      if (currentVersion() > i) return;
      db.exec(sql);
      if (remote) db.prepare('INSERT INTO schema_migrations(version) VALUES(?)').run(i + 1);
      else db.exec('PRAGMA user_version=' + (i + 1));
    });
  }
}

export function openDatabase({ demo, memory = false }) {
  if (!demo && !memory && process.env.TURSO_DATABASE_URL) {
    const db = new Database(process.env.TURSO_DATABASE_URL, {
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
    return connect(db, true);
  }
  const data =
    !demo && process.env.DATA_DIR
      ? resolve(process.env.DATA_DIR)
      : fileURLToPath(new URL('../../../data/', import.meta.url));
  if (!memory) mkdirSync(data, { recursive: true });
  const path = join(data, demo ? 'preview.db' : 'campus.db');
  const db = new DatabaseSync(memory ? ':memory:' : path);
  db.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;');
  return connect(db);
}

export function connect(db, remote = false) {
  migrate(db, remote);
  return {
    db,
    get: (sql, ...params) => {
      const row = db.prepare(sql).get(...params);
      if (row) delete row._metadata;
      return row;
    },
    run: (sql, ...params) => db.prepare(sql).run(...params),
    all: (sql, ...params) => db.prepare(sql).all(...params),
    transaction: (fn) => transaction(db, fn),
  };
}
