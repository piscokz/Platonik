import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  convertPlaceholdersToPg,
  buildPgPoolConfig,
  createPostgresAdapter,
  openDatabase,
  POSTGRES_SCHEMA_SQL
} from '../src/db/database.js';

test('convertPlaceholdersToPg converts unquoted ? placeholders and preserves literals', () => {
  const input =
    "INSERT INTO memories (user_id, fact, note) VALUES (?, 'apa kabar? it''s fine?', ?)";
  const converted = convertPlaceholdersToPg(input);
  assert.equal(
    converted,
    "INSERT INTO memories (user_id, fact, note) VALUES ($1, 'apa kabar? it''s fine?', $2)"
  );
});

test('buildPgPoolConfig handles standard URLs, sslmode, localhost, and Cloud SQL sockets', () => {
  const remoteProd = buildPgPoolConfig('postgresql://u:p@db.example.com:5432/platonik', {
    NODE_ENV: 'production'
  });
  assert.equal(remoteProd.connectionString, 'postgresql://u:p@db.example.com:5432/platonik');
  assert.deepEqual(remoteProd.ssl, { rejectUnauthorized: false });

  const requireSsl = buildPgPoolConfig(
    'postgresql://u:p@ep-cool.neon.tech/neondb?sslmode=require',
    { NODE_ENV: 'development', DATABASE_SSL_REJECT_UNAUTHORIZED: 'true' }
  );
  assert.deepEqual(requireSsl.ssl, { rejectUnauthorized: true });

  const localCfg = buildPgPoolConfig('postgresql://u:p@localhost:5432/platonik', {
    NODE_ENV: 'production'
  });
  assert.equal(localCfg.ssl, false);

  const cloudSqlUrl = buildPgPoolConfig(
    'postgresql://u:p@/platonik?host=/cloudsql/proj:asia-southeast2:inst',
    { NODE_ENV: 'production' }
  );
  assert.equal(cloudSqlUrl.ssl, false);

  const cloudSqlEnv = buildPgPoolConfig('', {
    NODE_ENV: 'production',
    CLOUD_SQL_CONNECTION_NAME: 'proj:asia-southeast2:inst',
    PGUSER: 'platonik_user',
    PGPASSWORD: 'secret',
    PGDATABASE: 'platonik_db'
  });
  assert.equal(cloudSqlEnv.host, '/cloudsql/proj:asia-southeast2:inst');
  assert.equal(cloudSqlEnv.user, 'platonik_user');
  assert.equal(cloudSqlEnv.password, 'secret');
  assert.equal(cloudSqlEnv.database, 'platonik_db');
  assert.equal(cloudSqlEnv.ssl, false);
});

test('createPostgresAdapter translates calls cleanly using a mock pg Pool', async () => {
  const calls = [];
  let ended = false;
  const mockPool = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (/RETURNING id/i.test(sql)) {
        return { rows: [{ id: '42' }], rowCount: 1 };
      }
      if (/SELECT/i.test(sql)) {
        return { rows: [{ id: '1', name: 'Raka' }], rowCount: 1 };
      }
      if (/UPDATE/i.test(sql)) {
        return { rows: [], rowCount: 3 };
      }
      return { rows: [], rowCount: 0 };
    },
    async end() {
      ended = true;
    }
  };

  const adapter = createPostgresAdapter(mockPool);
  assert.equal(adapter.dialect, 'postgres');

  await adapter.exec(POSTGRES_SCHEMA_SQL);
  assert.match(calls[0].sql, /BIGSERIAL PRIMARY KEY/);

  const row = await adapter.get('SELECT * FROM users WHERE id = ?', ['u1']);
  assert.deepEqual(row, { id: '1', name: 'Raka' });
  assert.equal(calls[1].sql, 'SELECT * FROM users WHERE id = $1');
  assert.deepEqual(calls[1].params, ['u1']);

  const rows = await adapter.all('SELECT * FROM users WHERE id = ?', ['u1']);
  assert.equal(rows.length, 1);

  const upd = await adapter.run('UPDATE users SET display_name = ? WHERE id = ?', ['Kai', 'u1']);
  assert.equal(upd.changes, 3);
  assert.equal(upd.lastInsertRowid, null);

  const newId = await adapter.insertReturningId(
    'INSERT INTO memories (user_id, fact) VALUES (?, ?);',
    ['u1', 'Suka matcha']
  );
  assert.equal(newId, 42);
  assert.equal(
    calls[calls.length - 1].sql,
    'INSERT INTO memories (user_id, fact) VALUES ($1, $2) RETURNING id'
  );
  assert.deepEqual(calls[calls.length - 1].params, ['u1', 'Suka matcha']);

  await adapter.close();
  assert.equal(ended, true);
});

test('openDatabase(:memory:) uses SQLite adapter end-to-end', async () => {
  const db = await openDatabase({ dbPath: ':memory:' });
  assert.equal(db.dialect, 'sqlite');

  const countRow = await db.get('SELECT COUNT(*) AS count FROM lounge_events');
  assert.ok(Number(countRow.count) >= 2, 'Expected initial seeded lounge events');

  const newId = await db.insertReturningId(
    `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
     VALUES (NULL, ?, 'cheer', ?, 0, ?)`,
    ['Tester', 'Uji adapter async SQLite', new Date().toISOString()]
  );
  assert.ok(Number.isInteger(newId) && newId > 0);

  const fetched = await db.get('SELECT author_name, message FROM lounge_events WHERE id = ?', [
    newId
  ]);
  assert.equal(fetched.author_name, 'Tester');

  const all = await db.all('SELECT id FROM lounge_events');
  assert.ok(all.length >= 3);

  const del = await db.run('DELETE FROM lounge_events WHERE id = ?', [newId]);
  assert.equal(del.changes, 1);

  // Test capsules table creation and operations in SQLite
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO users (id, username, display_name, password_hash, is_guest, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    ['u_capsule_tester', 'cap_tester', 'Capsule Tester', 'fakehash', now]
  );

  const capId = 'cap_test_123';
  await db.run(
    `INSERT INTO capsules (id, user_id, title, category, content, mood_tag, companion_persona, companion_note, status, created_at, unlocks_at, unlocked_at, reflection_note, is_milestone_shared)
     VALUES (?, ?, ?, 'tujuan', ?, 'semangat', 'kai', 'Catatan Kai', 'sealed', ?, ?, NULL, NULL, 0)`,
    [capId, 'u_capsule_tester', 'Uji Kapsul DB', 'Isi rahasia', now, now]
  );

  const capRow = await db.get('SELECT * FROM capsules WHERE id = ?', [capId]);
  assert.equal(capRow.title, 'Uji Kapsul DB');
  assert.equal(capRow.status, 'sealed');

  await db.run('UPDATE capsules SET status = ? WHERE id = ?', ['unlocked', capId]);
  const capRow2 = await db.get('SELECT status FROM capsules WHERE id = ?', [capId]);
  assert.equal(capRow2.status, 'unlocked');

  await db.close();
});

