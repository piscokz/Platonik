import crypto from 'node:crypto';
import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { formatCompanion } from '../companion/routes.js';
import { generateSealWitnessNote, generateUnlockCelebration } from './blessings.js';

const VALID_CATEGORIES = new Set(['refleksi', 'tujuan', 'janji', 'rahasia']);

export function formatCapsule(row, serverNowMs = Date.now()) {
  const unlocksMs = Date.parse(row.unlocks_at);
  const isPastUnlock = serverNowMs >= unlocksMs;
  const isUnlocked = row.status === 'unlocked';
  const isReady = isUnlocked || isPastUnlock;
  const remainingSec = isUnlocked || isPastUnlock ? 0 : Math.max(0, Math.ceil((unlocksMs - serverNowMs) / 1000));

  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    category: row.category,
    content: isUnlocked ? row.content : null,
    moodTag: row.mood_tag || 'tenang',
    companionPersona: row.companion_persona || 'sora',
    companionNote: row.companion_note || null,
    status: row.status,
    createdAt: row.created_at,
    unlocksAt: row.unlocks_at,
    unlockedAt: row.unlocked_at || null,
    reflectionNote: row.reflection_note || null,
    isMilestoneShared: Boolean(row.is_milestone_shared),
    isReady,
    remainingSec
  };
}

export async function handleCapsuleRoutes({ req, res, pathname, url, db, hub }) {
  if (!pathname.startsWith('/api/capsules')) {
    return false;
  }

  const user = await getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu.');
    return true;
  }

  // 1. GET /api/capsules
  if (req.method === 'GET' && pathname === '/api/capsules') {
    const filter = String(url.searchParams.get('filter') || 'all').toLowerCase();
    const serverNowMs = Date.now();

    const rows = await db.all(
      `SELECT id, user_id, title, category, content, mood_tag, companion_persona,
              companion_note, status, created_at, unlocks_at, unlocked_at,
              reflection_note, is_milestone_shared
       FROM capsules
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [user.id]
    );

    const formatted = rows.map((r) => formatCapsule(r, serverNowMs));
    let filtered = formatted;

    if (filter === 'sealed') {
      filtered = formatted.filter((c) => c.status === 'sealed' && !c.isReady);
    } else if (filter === 'ready') {
      filtered = formatted.filter((c) => c.status === 'sealed' && c.isReady);
    } else if (filter === 'unlocked') {
      filtered = formatted.filter((c) => c.status === 'unlocked');
    }

    const stats = {
      totalCount: formatted.length,
      sealedCount: formatted.filter((c) => c.status === 'sealed' && !c.isReady).length,
      readyCount: formatted.filter((c) => c.status === 'sealed' && c.isReady).length,
      unlockedCount: formatted.filter((c) => c.status === 'unlocked').length
    };

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsules: filtered,
      stats
    });
    return true;
  }

  // 2. POST /api/capsules (Create & Seal)
  if (req.method === 'POST' && pathname === '/api/capsules') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const category = String(body.category || 'refleksi').toLowerCase().trim();
    const moodTag = String(body.moodTag || 'tenang').trim();
    const nowMs = Date.now();

    if (!title || title.length < 2) {
      sendError(res, 400, 'Judul kapsul minimal 2 karakter.');
      return true;
    }
    if (title.length > 120) {
      sendError(res, 400, 'Judul kapsul maksimal 120 karakter.');
      return true;
    }
    if (!content || content.length < 3) {
      sendError(res, 400, 'Isi surat kapsul minimal 3 karakter.');
      return true;
    }
    if (content.length > 5000) {
      sendError(res, 400, 'Isi surat kapsul maksimal 5.000 karakter.');
      return true;
    }
    if (!VALID_CATEGORIES.has(category)) {
      sendError(
        res,
        400,
        `Kategori tidak valid. Pilih salah satu dari: ${Array.from(VALID_CATEGORIES).join(', ')}.`
      );
      return true;
    }

    let unlocksMs = 0;
    if (body.unlocksAt) {
      unlocksMs = Date.parse(body.unlocksAt);
      if (!Number.isFinite(unlocksMs)) {
        sendError(res, 400, 'Format waktu unlocksAt tidak valid.');
        return true;
      }
    } else if (Number.isFinite(Number(body.durationMinutes)) && Number(body.durationMinutes) > 0) {
      unlocksMs = nowMs + Math.round(Number(body.durationMinutes) * 60 * 1000);
    } else {
      sendError(res, 400, 'Tentukan waktu buka (unlocksAt atau durationMinutes).');
      return true;
    }

    if (unlocksMs <= nowMs + 5000) {
      sendError(res, 400, 'Waktu buka kapsul harus di masa depan (minimal 5 detik dari sekarang).');
      return true;
    }

    const companionRow = await db.get(
      `SELECT active_persona FROM user_companions WHERE user_id = ?`,
      [user.id]
    );
    const persona = companionRow?.active_persona || 'sora';
    const companionNote = generateSealWitnessNote(persona, { title, category, moodTag });

    const id = `cap_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date(nowMs).toISOString();
    const unlocksAt = new Date(unlocksMs).toISOString();

    await db.run(
      `INSERT INTO capsules (
         id, user_id, title, category, content, mood_tag,
         companion_persona, companion_note, status, created_at, unlocks_at,
         unlocked_at, reflection_note, is_milestone_shared
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'sealed', ?, ?, NULL, NULL, 0)`,
      [id, user.id, title, category, content, moodTag, persona, companionNote, createdAt, unlocksAt]
    );

    const createdRow = await db.get(`SELECT * FROM capsules WHERE id = ?`, [id]);
    sendJson(res, 201, {
      message: 'Kapsul waktu berhasil disegel di server.',
      capsule: formatCapsule(createdRow, nowMs)
    });
    return true;
  }

  // 3. POST /api/capsules/:id/unlock
  const unlockMatch = pathname.match(/^\/api\/capsules\/([^/]+)\/unlock$/);
  if (req.method === 'POST' && unlockMatch) {
    const capsuleId = unlockMatch[1];
    const row = await db.get(
      `SELECT * FROM capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    if (!row) {
      sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
      return true;
    }

    const nowMs = Date.now();
    const unlocksMs = Date.parse(row.unlocks_at);

    if (row.status !== 'unlocked' && nowMs < unlocksMs) {
      const remainingSec = Math.ceil((unlocksMs - nowMs) / 1000);
      sendError(
        res,
        403,
        `Kapsul ini masih disegel hingga ${row.unlocks_at}. Tersisa ${remainingSec} detik lagi.`
      );
      return true;
    }

    const now = new Date(nowMs).toISOString();
    if (row.status !== 'unlocked') {
      await db.run(
        `UPDATE capsules SET status = 'unlocked', unlocked_at = ? WHERE id = ?`,
        [now, row.id]
      );

      // Award +15 Bond XP to active companion
      let comp = await db.get(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`,
        [user.id]
      );
      if (!comp) {
        await db.run(
          `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
           VALUES (?, 'sora', 10, 1, 'calm', ?)`,
          [user.id, now]
        );
        comp = await db.get(
          `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
           FROM user_companions WHERE user_id = ?`,
          [user.id]
        );
      }

      const nextAffinity = Number(comp.affinity_score || 0) + 15;
      const nextBondLevel = Math.floor(nextAffinity / 50) + 1;
      await db.run(
        `UPDATE user_companions
         SET affinity_score = ?, bond_level = ?, current_mood = 'cheering', updated_at = ?
         WHERE user_id = ?`,
        [nextAffinity, nextBondLevel, now, user.id]
      );
    }

    const updatedRow = await db.get(`SELECT * FROM capsules WHERE id = ?`, [row.id]);
    const companionRow = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    const celebration = generateUnlockCelebration(updatedRow.companion_persona, {
      title: updatedRow.title,
      category: updatedRow.category
    });

    sendJson(res, 200, {
      message: 'Segel kapsul berhasil dibuka!',
      capsule: formatCapsule(updatedRow, nowMs),
      celebrationMessage: celebration,
      companion: companionRow ? formatCompanion(companionRow) : null,
      xpAwarded: 15
    });
    return true;
  }

  // 4. POST /api/capsules/:id/reflect
  const reflectMatch = pathname.match(/^\/api\/capsules\/([^/]+)\/reflect$/);
  if (req.method === 'POST' && reflectMatch) {
    const capsuleId = reflectMatch[1];
    const body = await readJsonBody(req);
    const reflectionNote = String(body.reflectionNote || '').trim();

    if (!reflectionNote || reflectionNote.length < 2) {
      sendError(res, 400, 'Tulis catatan refleksi minimal 2 karakter.');
      return true;
    }
    if (reflectionNote.length > 2000) {
      sendError(res, 400, 'Catatan refleksi maksimal 2.000 karakter.');
      return true;
    }

    const row = await db.get(
      `SELECT * FROM capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );
    if (!row) {
      sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
      return true;
    }
    if (row.status !== 'unlocked') {
      sendError(res, 400, 'Kapsul harus dibuka terlebih dahulu sebelum menulis refleksi.');
      return true;
    }

    await db.run(`UPDATE capsules SET reflection_note = ? WHERE id = ?`, [reflectionNote, row.id]);
    const updated = await db.get(`SELECT * FROM capsules WHERE id = ?`, [row.id]);

    sendJson(res, 200, {
      message: 'Catatan refleksi berhasil disimpan.',
      capsule: formatCapsule(updated, Date.now())
    });
    return true;
  }

  // 5. POST /api/capsules/:id/share-lounge
  const shareMatch = pathname.match(/^\/api\/capsules\/([^/]+)\/share-lounge$/);
  if (req.method === 'POST' && shareMatch) {
    const capsuleId = shareMatch[1];
    const row = await db.get(
      `SELECT * FROM capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    if (!row) {
      sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
      return true;
    }
    if (row.status !== 'unlocked') {
      sendError(res, 400, 'Hanya kapsul yang sudah terbuka yang dapat dibagikan ke lounge.');
      return true;
    }

    const now = new Date().toISOString();
    await db.run(`UPDATE capsules SET is_milestone_shared = 1 WHERE id = ?`, [row.id]);

    const milestoneText = `Membuka Kapsul Waktu: "${row.title}" (${row.category})!`;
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

    sendJson(res, 200, {
      shared: true,
      loungeEvent,
      message: 'Milestone kapsul berhasil dibagikan ke Live Lounge!'
    });
    return true;
  }

  // 6. DELETE /api/capsules/:id
  const deleteMatch = pathname.match(/^\/api\/capsules\/([^/]+)$/);
  if (req.method === 'DELETE' && deleteMatch) {
    const capsuleId = deleteMatch[1];
    const result = await db.run(
      `DELETE FROM capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    if (Number(result.changes) === 0) {
      sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
      return true;
    }

    sendJson(res, 200, { deleted: true, message: 'Kapsul waktu berhasil dihapus.' });
    return true;
  }

  return false;
}
