import crypto from 'node:crypto';
import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { getPersona } from '../companion/personas.js';

export const CAPSULE_CATEGORIES = {
  letter_to_self: {
    id: 'letter_to_self',
    label: 'Surat Masa Depan',
    icon: '✉️',
    description: 'Pesan mendalam dan pengingat untuk dirimu beberapa waktu ke depan.'
  },
  resolution: {
    id: 'resolution',
    label: 'Resolusi & Janji',
    icon: '🎯',
    description: 'Komitmen penting yang ingin kamu capai sebelum batas waktu tiba.'
  },
  prediction: {
    id: 'prediction',
    label: 'Prediksi Pribadi',
    icon: '🔮',
    description: 'Tebakan seru tentang apa yang akan terjadi pada kehidupan atau karyamu.'
  },
  gratitude: {
    id: 'gratitude',
    label: 'Apresiasi & Syukur',
    icon: '🌱',
    description: 'Ucapan terima kasih untuk dirimu saat ini yang sedang berjuang.'
  },
  secret_goal: {
    id: 'secret_goal',
    label: 'Target Rahasia',
    icon: '🗝️',
    description: 'Target personal yang disimpan secara sunyi tanpa gangguan.'
  }
};

export function formatCapsule(row, serverNowMs = Date.now(), revealContent = false) {
  const unlockMs = Date.parse(row.unlock_at);
  const isPastUnlock = unlockMs <= serverNowMs;
  const remainingSec = isPastUnlock ? 0 : Math.max(0, Math.ceil((unlockMs - serverNowMs) / 1000));
  const isSealed = row.status === 'sealed';
  const canUnseal = isPastUnlock && isSealed;
  const isOpened = row.status === 'unsealed' || row.status === 'archived';

  // Otoritas Keamanan: Konten DIRAHASIAKAN jika waktu server belum terpenuhi
  const content = (isOpened || (revealContent && isPastUnlock)) ? row.content : null;

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    categoryMeta: CAPSULE_CATEGORIES[row.category] || {
      id: row.category,
      label: row.category,
      icon: '📦'
    },
    hint: row.hint || null,
    persona: row.persona,
    status: row.status,
    unlockAt: row.unlock_at,
    unsealedAt: row.unsealed_at || null,
    createdAt: row.created_at,
    remainingSec,
    isSealed,
    canUnseal,
    isOpened,
    content
  };
}

function getGuardianSealMessage(personaId, title, unlockDateIso) {
  const dt = new Date(unlockDateIso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  switch (personaId) {
    case 'kai':
      return `Kai: "Kapsul '${title}' resmi terkunci di server. Sistem server-side Platonik menjamin teks ini tidak dapat dibaca hingga ${dt}. Tetaplah melangkah dan fokus pada aksi nyatamu."`;
    case 'hana':
      return `Hana: "Horee! Kapsul '${title}' sudah disegel manis dengan stempel lilin virtual! Aku akan menjaganya dengan hati-hati sampai ${dt}. Jangan tergoda untuk ngintip ya! ✨"`;
    case 'sora':
    default:
      return `Sora: "Suratmu '${title}' sudah tersimpan aman di brankas waktu Platonik. Aku akan menjaganya tetap rahasia sampai ${dt}. Saat harinya tiba, kita buka bersama ya."`;
  }
}

function getCompanionUnsealReflection(personaId, title) {
  switch (personaId) {
    case 'kai':
      return `Segel waktu untuk "${title}" resmi terbuka sesuai jadwal server. Mari kita evaluasi: seberapa jauh progres dan perbedaan cara pandangmu sejak surat ini pertama kali kamu kunci?`;
    case 'hana':
      return `Waktu yang ditunggu-tunggu tiba! Kapsul "${title}" sudah terbuka lebar! Membaca tulisan masa lalu selalu membawa kehangatan tersendiri. Gimana perasaanmu sekarang?`;
    case 'sora':
    default:
      return `Selamat telah sampai di titik ini. Kapsul "${title}" yang kita kunci tempo hari kini terbuka kembali. Luangkan waktu sejenak untuk membaca dan merenungkannya.`;
  }
}

function getCompanionFeedbackForReflection(personaId) {
  switch (personaId) {
    case 'kai':
      return `Catatan refleksi yang objektif dan berbobot. Mendokumentasikan perjalanan seperti ini adalah cara terbaik untuk mengukur pertumbuhan diri.`;
    case 'hana':
      return `Aaa, refleksimu menyentuh banget! Terima kasih sudah membagikan ceritamu. Aku bangga melihat kamu terus berkembang!`;
    case 'sora':
    default:
      return `Refleksi yang sangat bermakna. Setiap detik penantian dan proses telah membentuk dirimu yang sekarang menjadi lebih bijak.`;
  }
}

export async function handleCapsuleRoutes({ req, res, pathname, db, hub }) {
  if (!pathname.startsWith('/api/capsules')) {
    return false;
  }

  const user = await getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu untuk mengakses Lemari Kapsul Waktu.');
    return true;
  }

  const serverNowMs = Date.now();

  // GET /api/capsules - Daftar kapsul milik pengguna
  if (req.method === 'GET' && pathname === '/api/capsules') {
    const url = new URL(req.url, 'http://localhost');
    const filter = (url.searchParams.get('status') || 'all').toLowerCase();

    let sql = `SELECT id, user_id, title, category, content, hint, persona, status, unlock_at, unsealed_at, created_at
               FROM time_capsules WHERE user_id = ?`;
    const params = [user.id];

    if (filter === 'sealed') {
      sql += ` AND status = 'sealed'`;
    } else if (filter === 'unsealed') {
      sql += ` AND status IN ('unsealed', 'archived')`;
    }

    sql += ` ORDER BY created_at DESC`;

    const rows = await db.all(sql, params);
    const capsules = rows.map((row) => formatCapsule(row, serverNowMs, false));

    const totalCount = rows.length;
    const sealedCount = rows.filter((r) => r.status === 'sealed').length;
    const readyToUnsealCount = rows.filter((r) => {
      return r.status === 'sealed' && Date.parse(r.unlock_at) <= serverNowMs;
    }).length;
    const unsealedCount = rows.filter((r) => r.status === 'unsealed' || r.status === 'archived').length;

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      categories: CAPSULE_CATEGORIES,
      stats: {
        total: totalCount,
        sealed: sealedCount,
        readyToUnseal: readyToUnsealCount,
        unsealed: unsealedCount
      },
      capsules
    });
    return true;
  }

  // POST /api/capsules - Buat kapsul waktu baru
  if (req.method === 'POST' && pathname === '/api/capsules') {
    const body = await readJsonBody(req);
    const title = String(body.title || '').trim();
    const category = String(body.category || 'letter_to_self').trim();
    const content = String(body.content || '').trim();
    const hint = String(body.hint || '').trim();
    const persona = String(body.persona || 'sora').toLowerCase();
    const unlockAtStr = String(body.unlockAt || '').trim();

    if (!title || title.length < 2) {
      sendError(res, 400, 'Judul kapsul minimal 2 karakter.');
      return true;
    }
    if (title.length > 120) {
      sendError(res, 400, 'Judul kapsul maksimal 120 karakter.');
      return true;
    }
    if (!CAPSULE_CATEGORIES[category]) {
      sendError(res, 400, 'Kategori kapsul tidak valid.');
      return true;
    }
    if (!content || content.length < 2) {
      sendError(res, 400, 'Isi surat atau resolusi minimal 2 karakter.');
      return true;
    }
    if (content.length > 5000) {
      sendError(res, 400, 'Isi surat maksimal 5.000 karakter.');
      return true;
    }
    if (hint.length > 180) {
      sendError(res, 400, 'Petunjuk/teaser maksimal 180 karakter.');
      return true;
    }

    const personaConfig = getPersona(persona);
    const activePersona = personaConfig ? persona : 'sora';

    const unlockDate = new Date(unlockAtStr);
    const unlockMs = unlockDate.getTime();
    if (Number.isNaN(unlockMs)) {
      sendError(res, 400, 'Format waktu buka (unlockAt) tidak valid.');
      return true;
    }

    if (unlockMs <= serverNowMs) {
      sendError(res, 400, 'Waktu buka segel wajib di masa depan (setelah waktu server saat ini).');
      return true;
    }

    const id = crypto.randomUUID();
    const nowIso = new Date(serverNowMs).toISOString();
    const unlockIso = unlockDate.toISOString();

    await db.run(
      `INSERT INTO time_capsules (id, user_id, title, category, content, hint, persona, status, unlock_at, unsealed_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'sealed', ?, NULL, ?)`,
      [id, user.id, title, category, content, hint || null, activePersona, unlockIso, nowIso]
    );

    const insertedRow = await db.get(
      `SELECT id, user_id, title, category, content, hint, persona, status, unlock_at, unsealed_at, created_at
       FROM time_capsules WHERE id = ? AND user_id = ?`,
      [id, user.id]
    );

    const guardianMessage = getGuardianSealMessage(activePersona, title, unlockIso);

    sendJson(res, 201, {
      capsule: formatCapsule(insertedRow, serverNowMs, false),
      guardianMessage
    });
    return true;
  }

  // Routes with capsule ID: /api/capsules/:id/...
  const subMatch = pathname.match(/^\/api\/capsules\/([^/]+)(?:\/(unseal|reflections))?$/);
  if (!subMatch) {
    return false;
  }

  const capsuleId = decodeURIComponent(subMatch[1]);
  const action = subMatch[2] || null;

  const capsuleRow = await db.get(
    `SELECT id, user_id, title, category, content, hint, persona, status, unlock_at, unsealed_at, created_at
     FROM time_capsules WHERE id = ? AND user_id = ?`,
    [capsuleId, user.id]
  );

  if (!capsuleRow) {
    sendError(res, 404, 'Kapsul waktu tidak ditemukan atau bukan milikmu.');
    return true;
  }

  // GET /api/capsules/:id - Detail satu kapsul beserta refleksinya
  if (req.method === 'GET' && !action) {
    const reflections = await db.all(
      `SELECT id, capsule_id, user_id, author_role, reflection_text, created_at
       FROM capsule_reflections WHERE capsule_id = ? ORDER BY id ASC`,
      [capsuleId]
    );

    sendJson(res, 200, {
      serverNow: new Date(serverNowMs).toISOString(),
      capsule: formatCapsule(capsuleRow, serverNowMs, true),
      reflections: reflections.map((r) => ({
        id: r.id,
        authorRole: r.author_role,
        reflectionText: r.reflection_text,
        createdAt: r.created_at
      }))
    });
    return true;
  }

  // POST /api/capsules/:id/unseal - Buka segel kapsul
  if (req.method === 'POST' && action === 'unseal') {
    const unlockMs = Date.parse(capsuleRow.unlock_at);
    if (unlockMs > serverNowMs) {
      const waitSec = Math.max(1, Math.ceil((unlockMs - serverNowMs) / 1000));
      sendError(
        res,
        403,
        `Kapsul waktu masih terkunci rapat di server! Masih tersisa ${waitSec} detik lagi sebelum segel boleh dibuka.`
      );
      return true;
    }

    const nowIso = new Date(serverNowMs).toISOString();

    if (capsuleRow.status === 'sealed') {
      await db.run(
        `UPDATE time_capsules SET status = 'unsealed', unsealed_at = ? WHERE id = ? AND user_id = ?`,
        [nowIso, capsuleId, user.id]
      );

      // Buat refleksi pendamping otomatis menyambut dibukanya kapsul
      const greeting = getCompanionUnsealReflection(capsuleRow.persona, capsuleRow.title);
      await db.run(
        `INSERT INTO capsule_reflections (capsule_id, user_id, author_role, reflection_text, created_at)
         VALUES (?, ?, 'companion', ?, ?)`,
        [capsuleId, user.id, greeting, nowIso]
      );

      // Siarkan milestone perayaan ke Live Lounge
      if (hub) {
        const milestoneMsg = `${user.displayName} membuka Kapsul Waktu "${capsuleRow.title}" (${CAPSULE_CATEGORIES[capsuleRow.category]?.label || capsuleRow.category})!`;
        const eventId = await db.insertReturningId(
          `INSERT INTO lounge_events (user_id, author_name, event_type, message, cheers_count, created_at)
           VALUES (?, ?, 'milestone', ?, 1, ?)`,
          [user.id, user.displayName, milestoneMsg, nowIso]
        );

        hub.broadcast('milestone', {
          id: eventId,
          authorName: user.displayName,
          eventType: 'milestone',
          message: milestoneMsg,
          cheersCount: 1,
          createdAt: nowIso
        });
      }
    }

    const updatedRow = await db.get(
      `SELECT id, user_id, title, category, content, hint, persona, status, unlock_at, unsealed_at, created_at
       FROM time_capsules WHERE id = ? AND user_id = ?`,
      [capsuleId, user.id]
    );

    const reflections = await db.all(
      `SELECT id, capsule_id, user_id, author_role, reflection_text, created_at
       FROM capsule_reflections WHERE capsule_id = ? ORDER BY id ASC`,
      [capsuleId]
    );

    sendJson(res, 200, {
      success: true,
      capsule: formatCapsule(updatedRow, serverNowMs, true),
      reflections: reflections.map((r) => ({
        id: r.id,
        authorRole: r.author_role,
        reflectionText: r.reflection_text,
        createdAt: r.created_at
      }))
    });
    return true;
  }

  // POST /api/capsules/:id/reflections - Tambah catatan refleksi
  if (req.method === 'POST' && action === 'reflections') {
    if (capsuleRow.status === 'sealed' && Date.parse(capsuleRow.unlock_at) > serverNowMs) {
      sendError(res, 403, 'Kapsul belum dibuka. Buka segel terlebih dahulu sebelum menulis refleksi.');
      return true;
    }

    const body = await readJsonBody(req);
    const reflectionText = String(body.reflectionText || '').trim();
    const saveToMemory = Boolean(body.saveToMemory);

    if (!reflectionText || reflectionText.length < 2) {
      sendError(res, 400, 'Tulis catatan refleksi minimal 2 karakter.');
      return true;
    }
    if (reflectionText.length > 2000) {
      sendError(res, 400, 'Catatan refleksi maksimal 2.000 karakter.');
      return true;
    }

    const nowIso = new Date(serverNowMs).toISOString();

    // Simpan refleksi pengguna
    await db.run(
      `INSERT INTO capsule_reflections (capsule_id, user_id, author_role, reflection_text, created_at)
       VALUES (?, ?, 'user', ?, ?)`,
      [capsuleId, user.id, reflectionText, nowIso]
    );

    // Jawaban tanggapan dari Companion persona
    const companionFeedback = getCompanionFeedbackForReflection(capsuleRow.persona);
    await db.run(
      `INSERT INTO capsule_reflections (capsule_id, user_id, author_role, reflection_text, created_at)
       VALUES (?, ?, 'companion', ?, ?)`,
      [capsuleId, user.id, companionFeedback, new Date(Date.now() + 50).toISOString()]
    );

    let savedMemory = null;
    if (saveToMemory) {
      const fact = `[Refleksi Kapsul "${capsuleRow.title}"] ${reflectionText.slice(0, 160)}`;
      const memId = await db.insertReturningId(
        `INSERT INTO memories (user_id, category, fact, source, created_at)
         VALUES (?, 'refleksi', ?, 'capsule', ?)`,
        [user.id, fact, nowIso]
      );
      savedMemory = { id: memId, category: 'refleksi', fact };
    }

    const allReflections = await db.all(
      `SELECT id, capsule_id, user_id, author_role, reflection_text, created_at
       FROM capsule_reflections WHERE capsule_id = ? ORDER BY id ASC`,
      [capsuleId]
    );

    sendJson(res, 201, {
      success: true,
      savedMemory,
      companionFeedback,
      reflections: allReflections.map((r) => ({
        id: r.id,
        authorRole: r.author_role,
        reflectionText: r.reflection_text,
        createdAt: r.created_at
      }))
    });
    return true;
  }

  // DELETE /api/capsules/:id - Hapus kapsul
  if (req.method === 'DELETE' && !action) {
    await db.run(`DELETE FROM time_capsules WHERE id = ? AND user_id = ?`, [capsuleId, user.id]);
    sendJson(res, 200, { success: true, message: 'Kapsul waktu berhasil dihapus.' });
    return true;
  }

  return false;
}
