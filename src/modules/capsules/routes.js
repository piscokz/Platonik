import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { formatCompanion } from '../companion/routes.js';
import { getPersona } from '../companion/personas.js';
import {
  VALID_CATEGORIES,
  VALID_SEAL_COLORS,
  generateCapsuleId,
  formatCapsule,
  generateCompanionCapsuleReaction
} from './service.js';

export async function handleCapsulesRoutes({ req, res, pathname, url, db, hub }) {
  if (!pathname.startsWith('/api/capsules')) {
    return false;
  }

  // Public capsules feed (unsealed community inspiration)
  if (req.method === 'GET' && pathname === '/api/capsules/public') {
    const serverNowMs = Date.now();
    const rows = await db.all(
      `SELECT c.id, c.user_id, c.title, c.category, c.seal_color, c.content, c.created_at,
              c.unlock_at, c.is_unsealed, c.unsealed_at, c.reflection, c.companion_reaction,
              c.is_public, u.display_name AS author_name
       FROM time_capsules c
       JOIN users u ON c.user_id = u.id
       WHERE c.is_public = 1 AND c.is_unsealed = 1
       ORDER BY c.unsealed_at DESC
       LIMIT 20`
    );

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsules: rows.map((r) => formatCapsule(r, serverNowMs, false))
    });
    return true;
  }

  // All other capsule endpoints require authenticated user session
  const user = await getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu untuk mengakses brankas kapsul waktu.');
    return true;
  }

  // List user's capsules
  if (req.method === 'GET' && pathname === '/api/capsules') {
    const serverNowMs = Date.now();
    const statusFilter = url.searchParams.get('status') || 'all';

    const rows = await db.all(
      `SELECT id, user_id, title, category, seal_color, content, created_at,
              unlock_at, is_unsealed, unsealed_at, reflection, companion_reaction, is_public
       FROM time_capsules
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [user.id]
    );

    const formatted = rows.map((r) => formatCapsule(r, serverNowMs, true));

    let filtered = formatted;
    if (statusFilter === 'locked') {
      filtered = formatted.filter((c) => c.isLocked);
    } else if (statusFilter === 'ready') {
      filtered = formatted.filter((c) => !c.isLocked && !c.isUnsealed);
    } else if (statusFilter === 'unsealed') {
      filtered = formatted.filter((c) => c.isUnsealed);
    }

    const stats = {
      total: formatted.length,
      locked: formatted.filter((c) => c.isLocked).length,
      ready: formatted.filter((c) => !c.isLocked && !c.isUnsealed).length,
      unsealed: formatted.filter((c) => c.isUnsealed).length
    };

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsules: filtered,
      stats
    });
    return true;
  }

  // Create a new time-locked capsule
  if (req.method === 'POST' && pathname === '/api/capsules') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const category = String(body.category || 'resolusi').toLowerCase().trim();
    const sealColor = String(body.sealColor || 'ruby').toLowerCase().trim();
    const isPublic = Boolean(body.isPublic);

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
      sendError(res, 400, 'Isi surat kapsul maksimal 5000 karakter.');
      return true;
    }
    if (!VALID_CATEGORIES.includes(category)) {
      sendError(
        res,
        400,
        `Kategori tidak valid. Pilihan: ${VALID_CATEGORIES.join(', ')}`
      );
      return true;
    }
    if (!VALID_SEAL_COLORS.includes(sealColor)) {
      sendError(
        res,
        400,
        `Warna segel tidak valid. Pilihan: ${VALID_SEAL_COLORS.join(', ')}`
      );
      return true;
    }

    const serverNowMs = Date.now();
    let unlockTimeMs;

    if (body.unlockAt) {
      unlockTimeMs = Date.parse(body.unlockAt);
      if (Number.isNaN(unlockTimeMs)) {
        sendError(res, 400, 'Format tanggal unlockAt tidak valid (harus ISO-8601).');
        return true;
      }
    } else if (body.durationSec) {
      const sec = Number(body.durationSec);
      if (!Number.isFinite(sec) || sec < 3) {
        sendError(res, 400, 'Durasi kunci minimal 3 detik.');
        return true;
      }
      unlockTimeMs = serverNowMs + sec * 1000;
    } else {
      sendError(res, 400, 'Harap sertakan tanggal pembukaan unlockAt atau durasi durationSec.');
      return true;
    }

    // Must be in the future (minimum 3 seconds from server clock)
    if (unlockTimeMs <= serverNowMs + 1000) {
      sendError(
        res,
        400,
        'Waktu pembukaan (unlockAt) harus berada di masa depan berdasarkan jam server.'
      );
      return true;
    }

    const id = generateCapsuleId();
    const createdAt = new Date(serverNowMs).toISOString();
    const unlockAt = new Date(unlockTimeMs).toISOString();

    await db.run(
      `INSERT INTO time_capsules (id, user_id, title, category, seal_color, content, created_at, unlock_at, is_unsealed, unsealed_at, reflection, companion_reaction, is_public)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, NULL, ?)`,
      [id, user.id, title, category, sealColor, content, createdAt, unlockAt, isPublic ? 1 : 0]
    );

    const createdRow = await db.get(
      `SELECT id, user_id, title, category, seal_color, content, created_at,
              unlock_at, is_unsealed, unsealed_at, reflection, companion_reaction, is_public
       FROM time_capsules WHERE id = ?`,
      [id]
    );

    sendJson(res, 201, {
      serverNow: createdAt,
      capsule: formatCapsule(createdRow, serverNowMs, true),
      message: 'Kapsul waktu berhasil disegel! Isi surat kini terkunci aman di brankas server.'
    });
    return true;
  }

  // Handle /api/capsules/:id routes
  const matchId = pathname.match(/^\/api\/capsules\/([a-zA-Z0-9_-]+)(?:\/(unseal))?$/);
  if (!matchId) {
    return false;
  }

  const capsuleId = matchId[1];
  const subAction = matchId[2]; // 'unseal' or undefined

  // Fetch capsule
  const row = await db.get(
    `SELECT c.id, c.user_id, c.title, c.category, c.seal_color, c.content, c.created_at,
            c.unlock_at, c.is_unsealed, c.unsealed_at, c.reflection, c.companion_reaction,
            c.is_public, u.display_name AS author_name
     FROM time_capsules c
     JOIN users u ON c.user_id = u.id
     WHERE c.id = ?`,
    [capsuleId]
  );

  if (!row) {
    sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
    return true;
  }

  const isOwner = row.user_id === user.id;
  const isPublic = Number(row.is_public) === 1;

  if (!isOwner && !isPublic) {
    sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
    return true;
  }

  const serverNowMs = Date.now();
  const unlockMs = Date.parse(row.unlock_at);

  // Unseal ritual
  if (req.method === 'POST' && subAction === 'unseal') {
    if (!isOwner) {
      sendError(res, 403, 'Hanya pemilik kapsul yang dapat membuka segel lilin.');
      return true;
    }

    // STRICT TIME LOCK CHECK: Server authority enforces this!
    if (serverNowMs < unlockMs) {
      const remainingSec = Math.ceil((unlockMs - serverNowMs) / 1000);
      sendError(
        res,
        403,
        `Kapsul waktu masih terkunci hingga ${row.unlock_at}. Sisa waktu: ${remainingSec} detik. Jam server tidak mengizinkan pembukaan lebih awal.`
      );
      return true;
    }

    // If already unsealed, return without duplicate XP
    if (Number(row.is_unsealed) === 1) {
      sendJson(res, 200, {
        serverNow: new Date(serverNowMs).toISOString(),
        capsule: formatCapsule(row, serverNowMs, true),
        alreadyUnsealed: true
      });
      return true;
    }

    const body = await readJsonBody(req);
    const reflection = String(body.reflection || '').trim();
    if (reflection.length > 2000) {
      sendError(res, 400, 'Catatan refleksi maksimal 2000 karakter.');
      return true;
    }

    // Get companion active persona
    let companionRow = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    const personaId = companionRow?.active_persona || 'sora';
    const persona = getPersona(personaId);

    const companionReaction = generateCompanionCapsuleReaction({
      personaId,
      displayName: user.displayName,
      title: row.title,
      category: row.category,
      reflection
    });

    const nowIso = new Date(serverNowMs).toISOString();

    await db.run(
      `UPDATE time_capsules
       SET is_unsealed = 1, unsealed_at = ?, reflection = ?, companion_reaction = ?
       WHERE id = ?`,
      [nowIso, reflection || null, companionReaction, capsuleId]
    );

    // Award +15 Bond XP
    const prevAffinity = Number(companionRow?.affinity_score || 10);
    const nextAffinity = prevAffinity + 15;
    const nextBondLevel = Math.floor(nextAffinity / 50) + 1;

    await db.run(
      `UPDATE user_companions
       SET affinity_score = ?, bond_level = ?, current_mood = 'cheering', updated_at = ?
       WHERE user_id = ?`,
      [nextAffinity, nextBondLevel, nowIso, user.id]
    );

    // Record message from companion in conversation history
    const celebrationMsg = `[Pembukaan Kapsul "${row.title}"] ${companionReaction}`;
    await db.run(
      `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
       VALUES (?, ?, 'assistant', ?, 'cheering', ?)`,
      [user.id, persona.id, celebrationMsg, nowIso]
    );

    // If public or milestone, broadcast to live lounge
    let loungeEvent = null;
    if (isPublic) {
      const milestoneText = `Membuka segel kapsul waktu: "${row.title}" (${row.category})!`;
      const eventId = await db.insertReturningId(
        `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
         VALUES (?, ?, 'milestone', ?, 0, ?)`,
        [user.id, user.displayName, milestoneText, nowIso]
      );

      loungeEvent = {
        id: eventId,
        authorName: user.displayName,
        eventType: 'milestone',
        message: milestoneText,
        cheersCount: 0,
        createdAt: nowIso
      };
      hub.broadcast('milestone', loungeEvent);
    }

    const updatedRow = await db.get(
      `SELECT c.id, c.user_id, c.title, c.category, c.seal_color, c.content, c.created_at,
              c.unlock_at, c.is_unsealed, c.unsealed_at, c.reflection, c.companion_reaction,
              c.is_public, u.display_name AS author_name
       FROM time_capsules c
       JOIN users u ON c.user_id = u.id
       WHERE c.id = ?`,
      [capsuleId]
    );

    const updatedCompanion = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    sendJson(res, 200, {
      serverNow: nowIso,
      capsule: formatCapsule(updatedRow, serverNowMs, true),
      bondXpEarned: 15,
      companion: updatedCompanion ? formatCompanion(updatedCompanion) : null,
      companionReaction,
      loungeEvent
    });
    return true;
  }

  // Get single capsule details
  if (req.method === 'GET' && !subAction) {
    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsule: formatCapsule(row, serverNowMs, isOwner)
    });
    return true;
  }

  // Delete capsule
  if (req.method === 'DELETE' && !subAction) {
    if (!isOwner) {
      sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
      return true;
    }

    await db.run(`DELETE FROM time_capsules WHERE id = ? AND user_id = ?`, [capsuleId, user.id]);

    sendJson(res, 200, {
      deleted: true,
      id: capsuleId
    });
    return true;
  }

  return false;
}
