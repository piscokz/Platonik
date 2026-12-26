import crypto from 'node:crypto';
import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { formatCompanion } from '../companion/routes.js';
import { getPersona } from '../companion/personas.js';

export function formatCapsule(row, serverNowMs = Date.now()) {
  const unlocksMs = Date.parse(row.unlocks_at);
  const isPastUnlock = serverNowMs >= unlocksMs;
  const isSealed = row.status === 'sealed';
  const isLocked = isSealed && !isPastUnlock;
  const canUnlock = isSealed && isPastUnlock;
  const remainingSec = isSealed ? Math.max(0, Math.ceil((unlocksMs - serverNowMs) / 1000)) : 0;

  return {
    id: row.id,
    title: row.title,
    persona: row.persona || 'sora',
    sealStyle: row.seal_style || 'amber',
    status: row.status,
    isLocked,
    canUnlock,
    remainingSec,
    sealedAt: row.sealed_at,
    unlocksAt: row.unlocks_at,
    unlockedAt: row.unlocked_at || null,
    // Strictly mask content and reflection_reply when still time-locked
    content: isLocked ? null : row.content,
    reflectionReply: isLocked ? null : row.reflection_reply || null,
    createdAt: row.created_at
  };
}

export function generateCapsuleReflection({ personaId, title, content, userDisplayName, memories = [] }) {
  const pId = personaId === 'kai' || personaId === 'hana' ? personaId : 'sora';
  const memorySnippet =
    memories.length > 0 && memories[0]?.fact
      ? ` Aku teringat catatanmu sebelumnya: "${memories[0].fact}".`
      : '';

  if (pId === 'kai') {
    return (
      `Menarik sekali meninjau kembali surat "${title}" ini, ${userDisplayName}. ` +
      `Waktu yang telah berlalu membuktikan bahwa setiap komitmen yang dicatat memiliki bobot tersendiri.` +
      memorySnippet +
      ` Mari kita evaluasi langkah berikutnya dengan kepala dingin dan fokus terarah.`
    );
  }

  if (pId === 'hana') {
    return (
      `Wah, segel lilinnya akhirnya dibuka! 🎉 ${userDisplayName}, membaca kembali "${title}" bikin aku terharu sekaligus bangga. ` +
      `Kamu yang sekarang sedang menyapa dirimu di masa lalu dengan senyuman.` +
      memorySnippet +
      ` Tetap jaga api semangatmu ya, aku selalu dukung penuh!`
    );
  }

  // Default: Sora
  return (
    `Membaca kembali suratmu tentang "${title}", aku tersentuh melihat bagaimana waktu berjalan, ${userDisplayName}. ` +
    `Setiap kata yang kamu segel kini kembali menjadi pengingat yang menenangkan.` +
    memorySnippet +
    ` Tarik napas perlahan, syukuri setiap langkah kecil yang sudah kamu lalui hingga hari ini.`
  );
}

export async function handleCapsulesRoutes({ req, res, pathname, db, hub }) {
  if (!pathname.startsWith('/api/capsules')) {
    return false;
  }

  const user = await getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu.');
    return true;
  }

  // GET /api/capsules - List all capsules for user
  if (req.method === 'GET' && pathname === '/api/capsules') {
    const serverNowMs = Date.now();
    const rows = await db.all(
      `SELECT id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at
       FROM time_capsules
       WHERE user_id = ?
       ORDER BY created_at DESC`,
      [user.id]
    );

    const capsules = rows.map((row) => formatCapsule(row, serverNowMs));
    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsules
    });
    return true;
  }

  // POST /api/capsules/seal - Create/seal a new capsule
  if (req.method === 'POST' && pathname === '/api/capsules/seal') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    const content = String(body.content || '').trim();
    const persona = String(body.persona || 'sora').toLowerCase();
    const sealStyle = String(body.sealStyle || 'amber').toLowerCase();

    if (!title || title.length < 2 || title.length > 120) {
      sendError(res, 400, 'Judul kapsul harus diisi antara 2 hingga 120 karakter.');
      return true;
    }

    if (!content || content.length < 5 || content.length > 5000) {
      sendError(res, 400, 'Isi surat kapsul harus diisi antara 5 hingga 5000 karakter.');
      return true;
    }

    const validPersonas = ['sora', 'kai', 'hana', 'self'];
    const validStyles = ['amber', 'sage', 'sakura', 'indigo'];
    const resolvedPersona = validPersonas.includes(persona) ? persona : 'sora';
    const resolvedStyle = validStyles.includes(sealStyle) ? sealStyle : 'amber';

    const serverNowMs = Date.now();
    let unlocksMs;

    if (body.unlockInSec !== undefined) {
      const unlockInSec = Number(body.unlockInSec);
      if (!Number.isFinite(unlockInSec) || unlockInSec < 5 || unlockInSec > 365 * 86400) {
        sendError(res, 400, 'Durasi kunci harus antara 5 detik hingga 365 hari.');
        return true;
      }
      unlocksMs = serverNowMs + Math.round(unlockInSec * 1000);
    } else if (body.unlocksAt) {
      const parsed = Date.parse(body.unlocksAt);
      if (Number.isNaN(parsed) || parsed < serverNowMs + 5000) {
        sendError(res, 400, 'Waktu buka kapsul minimal 5 detik di masa depan.');
        return true;
      }
      if (parsed > serverNowMs + 365 * 86400 * 1000) {
        sendError(res, 400, 'Waktu buka maksimal 365 hari dari sekarang.');
        return true;
      }
      unlocksMs = parsed;
    } else {
      // Default: 24 jam (86400 detik)
      unlocksMs = serverNowMs + 86400 * 1000;
    }

    const id = `tc_${crypto.randomUUID()}`;
    const sealedAt = new Date(serverNowMs).toISOString();
    const unlocksAt = new Date(unlocksMs).toISOString();

    await db.run(
      `INSERT INTO time_capsules (id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'sealed', ?, ?, NULL, NULL, ?)`,
      [id, user.id, title, content, resolvedPersona, resolvedStyle, sealedAt, unlocksAt, sealedAt]
    );

    const inserted = await db.get(
      `SELECT id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at
       FROM time_capsules WHERE id = ? AND user_id = ?`,
      [id, user.id]
    );

    sendJson(res, 201, {
      message: 'Kapsul waktu berhasil disegel secara aman.',
      capsule: formatCapsule(inserted, serverNowMs)
    });
    return true;
  }

  // Match /api/capsules/:id/...
  const subMatch = pathname.match(/^\/api\/capsules\/([^/]+)(?:\/(unlock|archive))?$/);
  if (!subMatch) {
    return false;
  }

  const capsuleId = decodeURIComponent(subMatch[1]);
  const action = subMatch[2];

  const row = await db.get(
    `SELECT id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at
     FROM time_capsules WHERE id = ? AND user_id = ?`,
    [capsuleId, user.id]
  );

  if (!row) {
    sendError(res, 404, 'Kapsul waktu tidak ditemukan.');
    return true;
  }

  const serverNowMs = Date.now();

  // GET /api/capsules/:id
  if (req.method === 'GET' && !action) {
    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsule: formatCapsule(row, serverNowMs)
    });
    return true;
  }

  // DELETE /api/capsules/:id
  if (req.method === 'DELETE' && !action) {
    await db.run('DELETE FROM time_capsules WHERE id = ? AND user_id = ?', [capsuleId, user.id]);
    sendJson(res, 200, {
      ok: true,
      message: 'Kapsul waktu berhasil dihapus.'
    });
    return true;
  }

  // POST /api/capsules/:id/unlock
  if (req.method === 'POST' && action === 'unlock') {
    const unlocksMs = Date.parse(row.unlocks_at);

    // CRITICAL SECURITY GUARD: Server-Authoritative Time Check
    if (serverNowMs < unlocksMs) {
      const remainingSec = Math.ceil((unlocksMs - serverNowMs) / 1000);
      sendError(
        res,
        403,
        `Kapsul waktu ini masih tersegel hingga ${row.unlocks_at} (sisa ${remainingSec} detik). Jam server tidak dapat dimanipulasi.`
      );
      return true;
    }

    // If already unlocked
    if (row.status === 'unlocked' || row.status === 'archived') {
      sendJson(res, 200, {
        message: 'Kapsul waktu sudah dibuka sebelumnya.',
        capsule: formatCapsule(row, serverNowMs),
        awardedXp: 0
      });
      return true;
    }

    // Generate companion reflection
    const memories = await db.all(
      `SELECT fact FROM memories WHERE user_id = ? ORDER BY id DESC LIMIT 3`,
      [user.id]
    );

    const reflectionReply = generateCapsuleReflection({
      personaId: row.persona,
      title: row.title,
      content: row.content,
      userDisplayName: user.displayName,
      memories
    });

    const nowIso = new Date(serverNowMs).toISOString();

    await db.run(
      `UPDATE time_capsules
       SET status = 'unlocked', unlocked_at = ?, reflection_reply = ?
       WHERE id = ? AND user_id = ?`,
      [nowIso, reflectionReply, capsuleId, user.id]
    );

    // Award +20 Reflection XP
    let companionRow = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    if (!companionRow) {
      await db.run(
        `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
         VALUES (?, 'sora', 10, 1, 'calm', ?)`,
        [user.id, nowIso]
      );
      companionRow = await db.get(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`,
        [user.id]
      );
    }

    const nextAffinity = Number(companionRow.affinity_score || 0) + 20;
    const nextBondLevel = Math.floor(nextAffinity / 50) + 1;

    await db.run(
      `UPDATE user_companions
       SET affinity_score = ?, bond_level = ?, current_mood = 'cheering', updated_at = ?
       WHERE user_id = ?`,
      [nextAffinity, nextBondLevel, nowIso, user.id]
    );

    const persona = getPersona(companionRow.active_persona);
    const chatNotification = `Segel kapsul "${row.title}" berhasil dibuka! (+20 Reflection XP)`;
    await db.insertReturningId(
      `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
       VALUES (?, ?, 'assistant', ?, 'cheering', ?)`,
      [user.id, persona.id, chatNotification, nowIso]
    );

    // Post & broadcast milestone to Live Lounge
    const milestoneText = `Membuka Kapsul Waktu: "${row.title}"`;
    const eventId = await db.insertReturningId(
      `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
       VALUES (?, ?, 'milestone', ?, 0, ?)`,
      [user.id, user.displayName, milestoneText, nowIso]
    );

    if (hub) {
      hub.broadcast('milestone', {
        id: eventId,
        authorName: user.displayName,
        eventType: 'milestone',
        message: milestoneText,
        cheersCount: 0,
        createdAt: nowIso
      });
    }

    const updatedRow = await db.get(
      `SELECT id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at
       FROM time_capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    const updatedCompanion = await db.get(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`,
      [user.id]
    );

    sendJson(res, 200, {
      message: 'Segel lilin berhasil dibuka! Isi surat dan refleksi companion telah terungkap.',
      capsule: formatCapsule(updatedRow, serverNowMs),
      awardedXp: 20,
      companion: formatCompanion(updatedCompanion)
    });
    return true;
  }

  // POST /api/capsules/:id/archive
  if (req.method === 'POST' && action === 'archive') {
    if (row.status === 'sealed') {
      sendError(res, 400, 'Kapsul yang masih tersegel belum dapat diarsipkan.');
      return true;
    }

    await db.run(`UPDATE time_capsules SET status = 'archived' WHERE id = ? AND user_id = ?`, [
      capsuleId,
      user.id
    ]);

    const updated = await db.get(
      `SELECT id, user_id, title, content, persona, seal_style, status, sealed_at, unlocks_at, unlocked_at, reflection_reply, created_at
       FROM time_capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    sendJson(res, 200, {
      message: 'Kapsul berhasil diarsipkan.',
      capsule: formatCapsule(updated, serverNowMs)
    });
    return true;
  }

  return false;
}
