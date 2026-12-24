import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';

function formatEvent(row) {
  return {
    id: Number(row.id),
    authorName: row.author_name,
    eventType: row.event_type,
    message: row.message,
    cheersCount: Number(row.cheers_count || 0),
    createdAt: row.created_at
  };
}

export async function handleLoungeRoutes({ req, res, pathname, db, hub }) {
  if (!pathname.startsWith('/api/lounge')) {
    return false;
  }

  if (req.method === 'GET' && pathname === '/api/lounge/events') {
    const events = db
      .prepare(
        `SELECT id, author_name, event_type, message, cheers_count, created_at
         FROM lounge_events ORDER BY id DESC LIMIT 25`
      )
      .all()
      .map(formatEvent);

    sendJson(res, 200, {
      events,
      onlineCount: hub.getOnlineCount()
    });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/lounge/stream') {
    const user = getSessionUser(db, req);
    hub.addClient(req, res, user);
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/lounge/cheer') {
    const user = getSessionUser(db, req);
    if (!user) {
      sendError(res, 401, 'Silakan masuk untuk mengirim semangat.');
      return true;
    }

    const body = await readJsonBody(req);
    const targetEventId = body.targetEventId ? Number(body.targetEventId) : null;

    if (targetEventId && Number.isInteger(targetEventId)) {
      const updateRes = db
        .prepare(
          `UPDATE lounge_events SET cheers_count = cheers_count + 1 WHERE id = ?`
        )
        .run(targetEventId);

      if (Number(updateRes.changes) === 0) {
        sendError(res, 404, 'Aktivitas tidak ditemukan.');
        return true;
      }

      const row = db
        .prepare(
          `SELECT id, author_name, event_type, message, cheers_count, created_at
           FROM lounge_events WHERE id = ?`
        )
        .get(targetEventId);

      const event = formatEvent(row);
      hub.broadcast('cheer', { mode: 'reaction', event, cheeredBy: user.displayName });
      sendJson(res, 200, { mode: 'reaction', event });
      return true;
    }

    const message = String(body.message || '').trim();
    if (!message || message.length < 2) {
      sendError(res, 400, 'Tulis pesan semangat minimal 2 karakter.');
      return true;
    }
    if (message.length > 200) {
      sendError(res, 400, 'Pesan semangat maksimal 200 karakter.');
      return true;
    }

    const now = new Date().toISOString();
    const insertRes = db
      .prepare(
        `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
         VALUES (?, ?, 'cheer', ?, 0, ?)`
      )
      .run(user.id, user.displayName, message, now);

    const event = {
      id: Number(insertRes.lastInsertRowid),
      authorName: user.displayName,
      eventType: 'cheer',
      message,
      cheersCount: 0,
      createdAt: now
    };
    hub.broadcast('cheer', { mode: 'note', event });
    sendJson(res, 201, { mode: 'note', event });
    return true;
  }

  return false;
}
