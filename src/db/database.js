import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';


export const SQLITE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_guest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_companions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_persona TEXT NOT NULL DEFAULT 'sora',
  affinity_score INTEGER NOT NULL DEFAULT 10,
  bond_level INTEGER NOT NULL DEFAULT 1,
  current_mood TEXT NOT NULL DEFAULT 'calm',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  persona TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  emotion TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'catatan',
  fact TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'auto',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'completed', 'cancelled')),
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS lounge_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('milestone', 'cheer', 'join')),
  message TEXT NOT NULL,
  cheers_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('letter_to_self', 'resolution', 'prediction', 'gratitude', 'secret_goal')),
  content TEXT NOT NULL,
  hint TEXT,
  persona TEXT NOT NULL DEFAULT 'sora',
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unsealed', 'archived')),
  unlock_at TEXT NOT NULL,
  unsealed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS capsule_reflections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  capsule_id TEXT NOT NULL REFERENCES time_capsules(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK(author_role IN ('user', 'companion')),
  reflection_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id, id);
CREATE INDEX IF NOT EXISTS idx_memories_user_id ON memories(user_id, id);
CREATE INDEX IF NOT EXISTS idx_focus_user_status ON focus_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lounge_events_id ON lounge_events(id DESC);
CREATE INDEX IF NOT EXISTS idx_time_capsules_user_unlock ON time_capsules(user_id, unlock_at);
CREATE INDEX IF NOT EXISTS idx_capsule_reflections_capsule ON capsule_reflections(capsule_id, id);
`;

export const POSTGRES_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  is_guest INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_companions (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  active_persona TEXT NOT NULL DEFAULT 'sora',
  affinity_score INTEGER NOT NULL DEFAULT 10,
  bond_level INTEGER NOT NULL DEFAULT 1,
  current_mood TEXT NOT NULL DEFAULT 'calm',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS messages (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  persona TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  emotion TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'catatan',
  fact TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'auto',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal TEXT NOT NULL,
  duration_sec INTEGER NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active', 'completed', 'cancelled')),
  started_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  completed_at TEXT
);

CREATE TABLE IF NOT EXISTS lounge_events (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  author_name TEXT NOT NULL,
  event_type TEXT NOT NULL CHECK(event_type IN ('milestone', 'cheer', 'join')),
  message TEXT NOT NULL,
  cheers_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('letter_to_self', 'resolution', 'prediction', 'gratitude', 'secret_goal')),
  content TEXT NOT NULL,
  hint TEXT,
  persona TEXT NOT NULL DEFAULT 'sora',
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unsealed', 'archived')),
  unlock_at TEXT NOT NULL,
  unsealed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS capsule_reflections (
  id BIGSERIAL PRIMARY KEY,
  capsule_id TEXT NOT NULL REFERENCES time_capsules(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK(author_role IN ('user', 'companion')),
  reflection_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id, id);
CREATE INDEX IF NOT EXISTS idx_memories_user_id ON memories(user_id, id);
CREATE INDEX IF NOT EXISTS idx_focus_user_status ON focus_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lounge_events_id ON lounge_events(id DESC);
CREATE INDEX IF NOT EXISTS idx_time_capsules_user_unlock ON time_capsules(user_id, unlock_at);
CREATE INDEX IF NOT EXISTS idx_capsule_reflections_capsule ON capsule_reflections(capsule_id, id);
`;

export function convertPlaceholdersToPg(sql) {
  let out = '';
  let paramIndex = 1;
  let inSingleQuote = false;

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i];
    if (inSingleQuote) {
      out += ch;
      if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += "'";
          i += 1;
        } else {
          inSingleQuote = false;
        }
      }
      continue;
    }

    if (ch === "'") {
      inSingleQuote = true;
      out += ch;
      continue;
    }

    if (ch === '?') {
      out += `$${paramIndex}`;
      paramIndex += 1;
      continue;
    }

    out += ch;
  }

  return out;
}

export function buildPgPoolConfig(databaseUrl, env = process.env) {
  const poolDefaults = {
    max: Number(env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  };

  const trimmedUrl = String(databaseUrl || '').trim();
  const cloudSqlName = String(env.CLOUD_SQL_CONNECTION_NAME || '').trim();

  if (!trimmedUrl && cloudSqlName) {
    return {
      ...poolDefaults,
      host: `/cloudsql/${cloudSqlName}`,
      user: env.PGUSER || 'postgres',
      password: env.PGPASSWORD || '',
      database: env.PGDATABASE || 'postgres',
      ssl: false
    };
  }

  let parsed = null;
  try {
    parsed = new URL(trimmedUrl);
  } catch {
    parsed = null;
  }

  let queryParams = parsed?.searchParams || null;
  if (!queryParams) {
    const qIdx = trimmedUrl.indexOf('?');
    if (qIdx !== -1) {
      queryParams = new URLSearchParams(trimmedUrl.slice(qIdx + 1));
    }
  }

  const hostParam = queryParams?.get('host') || '';
  const sslModeParam = (queryParams?.get('sslmode') || '').toLowerCase();
  const hostname = (parsed?.hostname || '').toLowerCase();

  const isUnixSocket =
    hostParam.startsWith('/') ||
    hostParam.startsWith('/cloudsql/') ||
    hostname.startsWith('/') ||
    trimmedUrl.includes('/cloudsql/');

  const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1';
  const pgSslMode = String(env.PGSSLMODE || '').toLowerCase();

  let ssl = false;
  if (isUnixSocket) {
    ssl = false;
  } else if (pgSslMode === 'disable' || sslModeParam === 'disable' || isLocalHost) {
    ssl = false;
  } else if (
    sslModeParam === 'require' ||
    sslModeParam === 'verify-full' ||
    String(env.DATABASE_SSL || '').toLowerCase() === 'true' ||
    String(env.NODE_ENV || '').toLowerCase() === 'production'
  ) {
    ssl = {
      rejectUnauthorized:
        String(env.DATABASE_SSL_REJECT_UNAUTHORIZED || '').toLowerCase() === 'true'
    };
  }

  return {
    ...poolDefaults,
    connectionString: trimmedUrl,
    ssl
  };
}

export function createSqliteAdapter(sqliteDb) {
  return {
    dialect: 'sqlite',
    async get(sql, params = []) {
      const row = sqliteDb.prepare(sql).get(...params);
      return row ?? null;
    },
    async all(sql, params = []) {
      return sqliteDb.prepare(sql).all(...params);
    },
    async run(sql, params = []) {
      const result = sqliteDb.prepare(sql).run(...params);
      return {
        changes: Number(result.changes || 0),
        lastInsertRowid:
          result.lastInsertRowid !== undefined && result.lastInsertRowid !== null
            ? Number(result.lastInsertRowid)
            : null
      };
    },
    async insertReturningId(sql, params = []) {
      const result = sqliteDb.prepare(sql).run(...params);
      return Number(result.lastInsertRowid);
    },
    async exec(sql) {
      sqliteDb.exec(sql);
    },
    async close() {
      sqliteDb.close();
    }
  };
}

export function createPostgresAdapter(pool) {
  return {
    dialect: 'postgres',
    async get(sql, params = []) {
      const result = await pool.query(convertPlaceholdersToPg(sql), params);
      return result.rows[0] ?? null;
    },
    async all(sql, params = []) {
      const result = await pool.query(convertPlaceholdersToPg(sql), params);
      return result.rows;
    },
    async run(sql, params = []) {
      const result = await pool.query(convertPlaceholdersToPg(sql), params);
      return {
        changes: Number(result.rowCount || 0),
        lastInsertRowid: null
      };
    },
    async insertReturningId(sql, params = []) {
      const cleaned = sql.trim().replace(/;+$/, '');
      const withReturning = /\breturning\b/i.test(cleaned) ? cleaned : `${cleaned} RETURNING id`;
      const result = await pool.query(convertPlaceholdersToPg(withReturning), params);
      return Number(result.rows[0]?.id);
    },
    async exec(sql) {
      await pool.query(sql);
    },
    async close() {
      await pool.end();
    }
  };
}

export async function openDatabase(options = {}) {
  const opts = typeof options === 'string' ? { dbPath: options } : options || {};
  const env = opts.env || process.env;
  const dbPath = opts.dbPath ?? env.DB_PATH ?? './data/platonik.db';
  const explicitDatabaseUrl = opts.databaseUrl;
  const resolvedDatabaseUrl = String(
    explicitDatabaseUrl !== undefined ? explicitDatabaseUrl : env.DATABASE_URL || ''
  ).trim();
  const cloudSqlName = String(env.CLOUD_SQL_CONNECTION_NAME || '').trim();

  const forceInMemorySqlite = dbPath === ':memory:' && !String(explicitDatabaseUrl || '').trim();
  const usePostgres = !forceInMemorySqlite && (Boolean(resolvedDatabaseUrl) || Boolean(cloudSqlName));

  let adapter;
  if (usePostgres) {
    let PgPool;
    try {
      const pgModule = await import('pg');
      PgPool = pgModule.default?.Pool || pgModule.Pool;
    } catch (err) {
      throw new Error(
        'Driver PostgreSQL ("pg") diperlukan untuk koneksi DATABASE_URL namun paket belum terinstal: ' +
          err.message
      );
    }
    const config = buildPgPoolConfig(resolvedDatabaseUrl, env);
    const pool = new PgPool(config);
    adapter = createPostgresAdapter(pool);
    await adapter.exec(POSTGRES_SCHEMA_SQL);
  } else {
    const isMemory = dbPath === ':memory:';
    if (!isMemory) {
      fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
    }
    const sqliteDb = new DatabaseSync(dbPath);
    sqliteDb.exec('PRAGMA foreign_keys = ON;');
    if (!isMemory) {
      sqliteDb.exec('PRAGMA journal_mode = WAL;');
    }
    adapter = createSqliteAdapter(sqliteDb);
    await adapter.exec(SQLITE_SCHEMA_SQL);
  }

  await seedInitialLoungeEvents(adapter);
  return adapter;
}

async function seedInitialLoungeEvents(db) {
  const row = await db.get('SELECT COUNT(*) AS count FROM lounge_events');
  if (row && Number(row.count) > 0) {
    return;
  }

  const now = Date.now();
  await db.run(
    `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
     VALUES (NULL, ?, ?, ?, ?, ?)`,
    [
      'Sora (Host)',
      'cheer',
      'Selamat datang di Live Focus Lounge! Setiap sesi fokus yang selesai akan muncul di sini secara real-time.',
      3,
      new Date(now - 1000 * 60 * 18).toISOString()
    ]
  );
  await db.run(
    `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
     VALUES (NULL, ?, ?, ?, ?, ?)`,
    [
      'Kai (Host)',
      'milestone',
      'Menyelesaikan sesi deep work 25m: Merapikan skema API Platonik.',
      2,
      new Date(now - 1000 * 60 * 7).toISOString()
    ]
  );
}
