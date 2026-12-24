import crypto from 'node:crypto';
import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { formatCompanion } from '../companion/routes.js';
import { getPersona } from '../companion/personas.js';

function formatFocusSession(row, serverNowMs = Date.now()) {
  const endsMs = Date.parse(row.ends_at);
  const remainingSec =
    row.status === 'active' ? Math.max(0, Math.ceil((endsMs - serverNowMs) / 1000)) : 0;

  return {
    id: row.id,
    goal: row.goal,
    durationSec: Number(row.duration_sec),
    durationMinutes: Math.round(Number(row.duration_sec) / 60),
    status: row.status,
    startedAt: row.started_at,
    endsAt: row.ends_at,
    completedAt: row.completed_at || null,
    remainingSec
  };
}

function getFocusStats(db, userId) {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS completed_count, COALESCE(SUM(duration_sec), 0) AS total_sec
       FROM focus_sessions WHERE user_id = ? AND status = 'completed'`
    )
    .get(userId);

  return {
    completedCount: Number(row?.completed_count || 0),
    totalMinutes: Math.round(Number(row?.total_sec || 0) / 60)
  };
}

export async function handleFocusRoutes({ req, res, pathname, db, hub }) {
  if (!pathname.startsWith('/api/focus')) {
    return false;
  }

  const user = getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu.');
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/focus/state') {
    const serverNowMs = Date.now();
    const activeRow = db
      .prepare(
        `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
         FROM focus_sessions WHERE user_id = ? AND status = 'active'
         ORDER BY started_at DESC LIMIT 1`
      )
      .get(user.id);

    const recentRows = db
      .prepare(
        `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
         FROM focus_sessions WHERE user_id = ? AND status = 'completed'
         ORDER BY completed_at DESC LIMIT 8`
      )
      .all(user.id);

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      activeSession: activeRow ? formatFocusSession(activeRow, serverNowMs) : null,
      recentSessions: recentRows.map((row) => formatFocusSession(row, serverNowMs)),
      stats: getFocusStats(db, user.id)
    });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/focus/start') {
    const body = await readJsonBody(req);
    const goal = String(body.goal || '').trim();
    const durationMinutes = Number(body.durationMinutes);

    if (!goal || goal.length < 2) {
      sendError(res, 400, 'Tulis target fokus minimal 2 karakter.');
      return true;
    }
    if (goal.length > 140) {
      sendError(res, 400, 'Target fokus maksimal 140 karakter.');
      return true;
    }
    if (!Number.isFinite(durationMinutes) || durationMinutes < 1 || durationMinutes > 120) {
      sendError(res, 400, 'Durasi fokus harus antara 1 hingga 120 menit.');
      return true;
    }

    const existing = db
      .prepare(
        `SELECT id FROM focus_sessions WHERE user_id = ? AND status = 'active' LIMIT 1`
      )
      .get(user.id);

    if (existing) {
      sendError(res, 409, 'Masih ada sesi fokus aktif. Selesaikan atau batalkan dulu.');
      return true;
    }

    const id = crypto.randomUUID();
    const durationSec = Math.round(durationMinutes * 60);
    const startedMs = Date.now();
    const startedAt = new Date(startedMs).toISOString();
    const endsAt = new Date(startedMs + durationSec * 1000).toISOString();

    db.prepare(
      `INSERT INTO focus_sessions (id, user_id, goal, duration_sec, status, started_at, ends_at, completed_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, NULL)`
    ).run(id, user.id, goal, durationSec, startedAt, endsAt);

    db.prepare(
      `UPDATE user_companions SET current_mood = 'focused', updated_at = ? WHERE user_id = ?`
    ).run(startedAt, user.id);

    const created = db
      .prepare(
        `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
         FROM focus_sessions WHERE id = ?`
      )
      .get(id);

    const companionRow = db
      .prepare(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`
      )
      .get(user.id);

    sendJson(res, 201, {
      serverNow: startedAt,
      session: formatFocusSession(created, startedMs),
      companion: companionRow ? formatCompanion(companionRow) : null
    });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/focus/complete') {
    const body = await readJsonBody(req);
    const sessionId = String(body.sessionId || '').trim();

    const row = sessionId
      ? db
          .prepare(
            `SELECT id, user_id, goal, duration_sec, status, started_at, ends_at
             FROM focus_sessions WHERE id = ? AND user_id = ?`
          )
          .get(sessionId, user.id)
      : db
          .prepare(
            `SELECT id, user_id, goal, duration_sec, status, started_at, ends_at
             FROM focus_sessions WHERE user_id = ? AND status = 'active'
             ORDER BY started_at DESC LIMIT 1`
          )
          .get(user.id);

    if (!row) {
      sendError(res, 404, 'Sesi fokus aktif tidak ditemukan.');
      return true;
    }
    if (row.status !== 'active') {
      sendError(res, 409, 'Sesi fokus ini sudah selesai atau dibatalkan.');
      return true;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE focus_sessions SET status = 'completed', completed_at = ? WHERE id = ? AND user_id = ?`
    ).run(now, row.id, user.id);

    let companionRow = db
      .prepare(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`
      )
      .get(user.id);

    if (!companionRow) {
      db.prepare(
        `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
         VALUES (?, 'sora', 10, 1, 'calm', ?)`
      ).run(user.id, now);
      companionRow = db
        .prepare(
          `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
           FROM user_companions WHERE user_id = ?`
        )
        .get(user.id);
    }

    const durationMin = Math.round(Number(row.duration_sec) / 60);
    const nextAffinity = Number(companionRow.affinity_score || 0) + 12;
    const nextBondLevel = Math.floor(nextAffinity / 50) + 1;

    db.prepare(
      `UPDATE user_companions
       SET affinity_score = ?, bond_level = ?, current_mood = 'cheering', updated_at = ?
       WHERE user_id = ?`
    ).run(nextAffinity, nextBondLevel, now, user.id);

    const persona = getPersona(companionRow.active_persona);
    const celebrationText = `Kerja bagus, ${user.displayName}! Sesi fokus ${durationMin} menit untuk "${row.goal}" selesai. (+12 Bond XP)`;
    const msgRes = db
      .prepare(
        `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
         VALUES (?, ?, 'assistant', ?, 'cheering', ?)`
      )
      .run(user.id, persona.id, celebrationText, now);

    const milestoneText = `Menyelesaikan sesi fokus ${durationMin}m: ${row.goal}`;
    const eventRes = db
      .prepare(
        `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
         VALUES (?, ?, 'milestone', ?, 0, ?)`
      )
      .run(user.id, user.displayName, milestoneText, now);

    const loungeEvent = {
      id: Number(eventRes.lastInsertRowid),
      authorName: user.displayName,
      eventType: 'milestone',
      message: milestoneText,
      cheersCount: 0,
      createdAt: now
    };
    hub.broadcast('milestone', loungeEvent);

    const updatedCompanion = db
      .prepare(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`
      )
      .get(user.id);

    const completedSession = db
      .prepare(
        `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
         FROM focus_sessions WHERE id = ?`
      )
      .get(row.id);

    sendJson(res, 200, {
      session: formatFocusSession(completedSession),
      stats: getFocusStats(db, user.id),
      companion: formatCompanion(updatedCompanion),
      assistantMessage: {
        id: Number(msgRes.lastInsertRowid),
        persona: persona.id,
        role: 'assistant',
        content: celebrationText,
        emotion: 'cheering',
        createdAt: now
      },
      loungeEvent,
      xpAwarded: 12
    });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/focus/cancel') {
    const body = await readJsonBody(req);
    const sessionId = String(body.sessionId || '').trim();

    const result = sessionId
      ? db
          .prepare(
            `UPDATE focus_sessions SET status = 'cancelled'
             WHERE id = ? AND user_id = ? AND status = 'active'`
          )
          .run(sessionId, user.id)
      : db
          .prepare(
            `UPDATE focus_sessions SET status = 'cancelled'
             WHERE user_id = ? AND status = 'active'`
          )
          .run(user.id);

    if (Number(result.changes) === 0) {
      sendError(res, 404, 'Tidak ada sesi fokus aktif untuk dibatalkan.');
      return true;
    }

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE user_companions SET current_mood = 'calm', updated_at = ? WHERE user_id = ?`
    ).run(now, user.id);

    const updatedCompanion = db
      .prepare(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`
      )
      .get(user.id);

    sendJson(res, 200, {
      ok: true,
      companion: updatedCompanion ? formatCompanion(updatedCompanion) : null
    });
    return true;
  }

  return false;
}
