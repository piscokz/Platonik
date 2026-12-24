import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const SCHEMA_SQL = `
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

CREATE INDEX IF NOT EXISTS idx_messages_user_id ON messages(user_id, id);
CREATE INDEX IF NOT EXISTS idx_memories_user_id ON memories(user_id, id);
CREATE INDEX IF NOT EXISTS idx_focus_user_status ON focus_sessions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_lounge_events_id ON lounge_events(id DESC);
`;

export function openDatabase(dbPath = './data/platonik.db') {
  const isMemory = dbPath === ':memory:';
  if (!isMemory) {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (!isMemory) {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec(SCHEMA_SQL);

  seedInitialLoungeEvents(db);
  return db;
}

function seedInitialLoungeEvents(db) {
  const row = db.prepare('SELECT COUNT(*) AS count FROM lounge_events').get();
  if (row && Number(row.count) > 0) {
    return;
  }

  const now = Date.now();
  const insert = db.prepare(
    `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
     VALUES (NULL, ?, ?, ?, ?, ?)`
  );

  insert.run(
    'Sora (Host)',
    'cheer',
    'Selamat datang di Live Focus Lounge! Setiap sesi fokus yang selesai akan muncul di sini secara real-time.',
    3,
    new Date(now - 1000 * 60 * 18).toISOString()
  );
  insert.run(
    'Kai (Host)',
    'milestone',
    'Menyelesaikan sesi deep work 25m: Merapikan skema API Platonik.',
    2,
    new Date(now - 1000 * 60 * 7).toISOString()
  );
}
