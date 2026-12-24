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

async function getFocusStats(db, userId) {
  const row = await db.get(
    `SELECT COUNT(*) AS completed_count, COALESCE(SUM(duration_sec), 0) AS total_sec
     FROM focus_sessions WHERE user_id = ? AND status = 'completed'`,
    [userId]
  );

  return {
    completedCount: Number(row?.completed_count || 0),
    totalMinutes: Math.round(Number(row?.total_sec || 0) / 60)
  };
}

export async function handleFocusRoutes({ req, res, pathname, db, hub }) {
  if (!pathname.startsWith('/api/focus')) {
    return false;
  }

  const user = await getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu.');
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/focus/state') {
    const serverNowMs = Date.now();
    const activeRow = await db.get(
      `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
       FROM focus_sessions WHERE user_id = ? AND status = 'active'
       ORDER BY started_at DESC LIMIT 1`,
      [user.id]
    );

    const recentRows = await db.all(
      `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
       FROM focus_sessions WHERE user_id = ? AND status = 'completed'
       ORDER BY completed_at DESC LIMIT 8`,
      [user.id]
    );

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      activeSession: activeRow ? formatFocusSession(activeRow, serverNowMs) : null,
      recentSessions: recentRows.map((row) => formatFocusSession(row, serverNowMs)),
      stats: await getFocusStats(db, user.id)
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

    const existing = await db.get(
      `SELECT id FROM focus_sessions WHERE user_id = ? AND status = 'active' LIMIT 1`,
      [user.id]
    );

    if (existing) {
      sendError(res, 409, 'Masih ada sesi fokus aktif. Selesaikan atau batalkan dulu.');
      return true;
    }

    const id = crypto.randomUUID();
    const durationSec = Math.round(durationMinutes * 60);
    const startedMs = Date.now();
    const startedAt = new Date(startedMs).toISOString();
    const endsAt = new Date(startedMs + durationSec * 1000).toISOString();

    await db.run(
      `INSERT INTO focus_sessions (id, user_id, goal, duration_sec, status, started_at, ends_at, completed_at)
       VALUES (?, ?, ?, ?, 'active', ?, ?, NULL)`,
      [id, user.id, goal, durationSec, startedAt, endsAt]
    );

    await db.run(
      `UPDATE user_companions SET current_mood = 'focused', updated_at = ? WHERE user_id = ?`,
      [startedAt, user.id]
    );

    const created = await db.get(
      `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
       FROM focus_sessions WHERE id = ?`,
      [id]
    );

    const companionRow = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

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
      ? await db.get(
          `SELECT id, user_id, goal, duration_sec, status, started_at, ends_at
           FROM focus_sessions WHERE id = ? AND user_id = ?`,
          [sessionId, user.id]
        )
      : await db.get(
          `SELECT id, user_id, goal, duration_sec, status, started_at, ends_at
           FROM focus_sessions WHERE user_id = ? AND status = 'active'
           ORDER BY started_at DESC LIMIT 1`,
          [user.id]
        );

    if (!row) {
      sendError(res, 404, 'Sesi fokus aktif tidak ditemukan.');
      return true;
    }
    if (row.status !== 'active') {
      sendError(res, 409, 'Sesi fokus ini sudah selesai atau dibatalkan.');
      return true;
    }

    const now = new Date().toISOString();
    await db.run(
      `UPDATE focus_sessions SET status = 'completed', completed_at = ? WHERE id = ? AND user_id = ?`,
      [now, row.id, user.id]
    );

    let companionRow = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    if (!companionRow) {
      await db.run(
        `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
         VALUES (?, 'sora', 10, 1, 'calm', ?)`,
        [user.id, now]
      );
      companionRow = await db.get(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`,
        [user.id]
      );
    }

    const durationMin = Math.round(Number(row.duration_sec) / 60);
    const nextAffinity = Number(companionRow.affinity_score || 0) + 12;
    const nextBondLevel = Math.floor(nextAffinity / 50) + 1;

    await db.run(
      `UPDATE user_companions
       SET affinity_score = ?, bond_level = ?, current_mood = 'cheering', updated_at = ?
       WHERE user_id = ?`,
      [nextAffinity, nextBondLevel, now, user.id]
    );

    const persona = getPersona(companionRow.active_persona);
    const celebrationText = `Kerja bagus, ${user.displayName}! Sesi fokus ${durationMin} menit untuk "${row.goal}" selesai. (+12 Bond XP)`;
    const msgId = await db.insertReturningId(
      `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
       VALUES (?, ?, 'assistant', ?, 'cheering', ?)`,
      [user.id, persona.id, celebrationText, now]
    );

    const milestoneText = `Menyelesaikan sesi fokus ${durationMin}m: ${row.goal}`;
    const eventId = await db.insertReturningId(
      `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
       VALUES (?, ?, 'milestone', ?, 0, ?)`,
      [user.id, user.displayName, milestoneText, now]
    );

    const loungeEvent = {
      id: eventId,
      authorName: user.displayName,
      eventType: 'milestone',
      message: milestoneText,
      cheersCount: 0,
      createdAt: now
    };
    hub.broadcast('milestone', loungeEvent);

    const updatedCompanion = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    const completedSession = await db.get(
      `SELECT id, goal, duration_sec, status, started_at, ends_at, completed_at
       FROM focus_sessions WHERE id = ?`,
      [row.id]
    );

    sendJson(res, 200, {
      session: formatFocusSession(completedSession),
      stats: await getFocusStats(db, user.id),
      companion: formatCompanion(updatedCompanion),
      assistantMessage: {
        id: msgId,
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
      ? await db.run(
          `UPDATE focus_sessions SET status = 'cancelled'
           WHERE id = ? AND user_id = ? AND status = 'active'`,
          [sessionId, user.id]
        )
      : await db.run(
          `UPDATE focus_sessions SET status = 'cancelled'
           WHERE user_id = ? AND status = 'active'`,
          [user.id]
        );

    if (Number(result.changes) === 0) {
      sendError(res, 404, 'Tidak ada sesi fokus aktif untuk dibatalkan.');
      return true;
    }

    const now = new Date().toISOString();
    await db.run(
      `UPDATE user_companions SET current_mood = 'calm', updated_at = ? WHERE user_id = ?`,
      [now, user.id]
    );

    const updatedCompanion = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    sendJson(res, 200, {
      ok: true,
      companion: updatedCompanion ? formatCompanion(updatedCompanion) : null
    });
    return true;
  }

  return false;
}
