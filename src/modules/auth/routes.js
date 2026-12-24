import crypto from 'node:crypto';
import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import {
  hashPassword,
  verifyPassword,
  createSession,
  getSessionUser,
  destroySession,
  sessionCookieHeader,
  clearSessionCookieHeader
} from '../../lib/auth.js';
import { PERSONAS } from '../companion/personas.js';

async function provisionUserCompanion(db, userId) {
  const now = new Date().toISOString();
  await db.run(
    `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
     VALUES (?, 'sora', 10, 1, 'calm', ?)`,
    [userId, now]
  );

  await db.run(
    `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
     VALUES (?, 'sora', 'assistant', ?, 'calm', ?)`,
    [userId, PERSONAS.sora.welcomeMessage, now]
  );
}

export async function handleAuthRoutes({ req, res, pathname, db, hub }) {
  if (req.method === 'GET' && pathname === '/api/auth/me') {
    const user = await getSessionUser(db, req);
    sendJson(res, 200, { user });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/register') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');
    const displayName = String(body.displayName || '').trim() || username;

    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      sendError(res, 400, 'Username harus 3–24 karakter (huruf, angka, atau underscore).');
      return true;
    }
    if (password.length < 6) {
      sendError(res, 400, 'Password minimal 6 karakter.');
      return true;
    }
    if (displayName.length > 40) {
      sendError(res, 400, 'Nama tampilan maksimal 40 karakter.');
      return true;
    }

    const existing = await db.get('SELECT id FROM users WHERE username = ?', [username]);
    if (existing) {
      sendError(res, 409, 'Username sudah digunakan.');
      return true;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const passwordHash = hashPassword(password);

    await db.run(
      `INSERT INTO users (id, username, display_name, password_hash, is_guest, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`,
      [userId, username, displayName, passwordHash, now]
    );

    await provisionUserCompanion(db, userId);

    const { token } = await createSession(db, userId);
    const user = { id: userId, username, displayName, isGuest: false, createdAt: now };

    const joinId = await db.insertReturningId(
      `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
       VALUES (?, ?, 'join', ?, 0, ?)`,
      [userId, displayName, `${displayName} baru bergabung ke Platonik.`, now]
    );

    hub.broadcast('join', {
      id: joinId,
      authorName: displayName,
      eventType: 'join',
      message: `${displayName} baru bergabung ke Platonik.`,
      cheersCount: 0,
      createdAt: now
    });

    sendJson(res, 201, { user }, { 'Set-Cookie': sessionCookieHeader(token) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    const body = await readJsonBody(req);
    const username = String(body.username || '').trim().toLowerCase();
    const password = String(body.password || '');

    if (!username || !password) {
      sendError(res, 400, 'Username dan password wajib diisi.');
      return true;
    }

    const row = await db.get(
      `SELECT id, username, display_name, password_hash, is_guest, created_at
       FROM users WHERE username = ?`,
      [username]
    );

    if (!row || !verifyPassword(password, row.password_hash)) {
      sendError(res, 401, 'Username atau password salah.');
      return true;
    }

    const { token } = await createSession(db, row.id);
    const user = {
      id: row.id,
      username: row.username,
      displayName: row.display_name,
      isGuest: Boolean(row.is_guest),
      createdAt: row.created_at
    };
    sendJson(res, 200, { user }, { 'Set-Cookie': sessionCookieHeader(token) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/guest') {
    const suffix = crypto.randomInt(1000, 9999);
    const rand = crypto.randomBytes(3).toString('hex');
    const userId = crypto.randomUUID();
    const username = `tamu_${rand}`;
    const displayName = `Tamu #${suffix}`;
    const now = new Date().toISOString();
    const randomPasswordHash = hashPassword(crypto.randomBytes(24).toString('hex'));

    await db.run(
      `INSERT INTO users (id, username, display_name, password_hash, is_guest, created_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [userId, username, displayName, randomPasswordHash, now]
    );

    await provisionUserCompanion(db, userId);

    const { token } = await createSession(db, userId);
    const user = { id: userId, username, displayName, isGuest: true, createdAt: now };

    sendJson(res, 201, { user }, { 'Set-Cookie': sessionCookieHeader(token) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    await destroySession(db, req);
    sendJson(res, 200, { ok: true }, { 'Set-Cookie': clearSessionCookieHeader() });
    return true;
  }

  return false;
}
