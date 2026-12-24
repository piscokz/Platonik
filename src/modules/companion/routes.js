import { readJsonBody, sendJson, sendError } from '../../lib/http.js';
import { getSessionUser } from '../../lib/auth.js';
import { PERSONAS, PERSONA_LIST, getPersona, getMoodLabel } from './personas.js';
import { extractMemoryCandidates, generateCompanionReply } from './llm.js';

export function formatCompanion(row) {
  const persona = getPersona(row.active_persona);
  const affinityScore = Number(row.affinity_score || 0);
  const bondLevel = Math.floor(affinityScore / 50) + 1;
  const levelProgress = affinityScore % 50;

  return {
    activePersona: persona.id,
    personaName: persona.name,
    personaRole: persona.role,
    personaAvatar: persona.avatar,
    personaAccent: persona.accent,
    affinityScore,
    bondLevel,
    levelProgress,
    nextLevelXp: 50,
    currentMood: row.current_mood || 'calm',
    moodLabel: getMoodLabel(persona.id, row.current_mood || 'calm'),
    updatedAt: row.updated_at
  };
}

function getOrCreateCompanion(db, userId) {
  let row = db
    .prepare(
      `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
       FROM user_companions WHERE user_id = ?`
    )
    .get(userId);

  if (!row) {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO user_companions (user_id, active_persona, affinity_score, bond_level, current_mood, updated_at)
       VALUES (?, 'sora', 10, 1, 'calm', ?)`
    ).run(userId, now);
    row = db
      .prepare(
        `SELECT user_id, active_persona, affinity_score, bond_level, current_mood, updated_at
         FROM user_companions WHERE user_id = ?`
      )
      .get(userId);
  }
  return row;
}

function formatMessage(row) {
  return {
    id: Number(row.id),
    persona: row.persona,
    role: row.role,
    content: row.content,
    emotion: row.emotion || 'calm',
    createdAt: row.created_at
  };
}

function formatMemory(row) {
  return {
    id: Number(row.id),
    category: row.category,
    fact: row.fact,
    source: row.source,
    createdAt: row.created_at
  };
}

function getPublicPersonas() {
  return PERSONA_LIST.map((p) => ({
    id: p.id,
    name: p.name,
    role: p.role,
    tagline: p.tagline,
    avatar: p.avatar,
    accent: p.accent
  }));
}

function getEngineName() {
  return (process.env.GEMINI_API_KEY || '').trim() ? 'gemini' : 'local-persona';
}

export async function handleCompanionRoutes({ req, res, pathname, db }) {
  if (!pathname.startsWith('/api/companion')) {
    return false;
  }

  const user = getSessionUser(db, req);
  if (!user) {
    sendError(res, 401, 'Silakan masuk terlebih dahulu.');
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/companion/state') {
    const companionRow = getOrCreateCompanion(db, user.id);
    const messages = db
      .prepare(
        `SELECT id, persona, role, content, emotion, created_at
         FROM messages WHERE user_id = ? ORDER BY id ASC LIMIT 120`
      )
      .all(user.id)
      .map(formatMessage);

    const memories = db
      .prepare(
        `SELECT id, category, fact, source, created_at
         FROM memories WHERE user_id = ? ORDER BY id DESC`
      )
      .all(user.id)
      .map(formatMemory);

    sendJson(res, 200, {
      companion: formatCompanion(companionRow),
      personas: getPublicPersonas(),
      messages,
      memories,
      engine: getEngineName()
    });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/companion/persona') {
    const body = await readJsonBody(req);
    const personaId = String(body.persona || '').trim().toLowerCase();
    if (!Object.hasOwn(PERSONAS, personaId)) {
      sendError(res, 400, 'Persona tidak dikenali. Pilih: sora, kai, atau hana.');
      return true;
    }

    const now = new Date().toISOString();
    getOrCreateCompanion(db, user.id);
    db.prepare(
      `UPDATE user_companions SET active_persona = ?, current_mood = 'calm', updated_at = ?
       WHERE user_id = ?`
    ).run(personaId, now, user.id);

    const updated = getOrCreateCompanion(db, user.id);
    sendJson(res, 200, { companion: formatCompanion(updated) });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/companion/chat') {
    const body = await readJsonBody(req);
    const message = String(body.message || '').trim();
    if (!message) {
      sendError(res, 400, 'Pesan tidak boleh kosong.');
      return true;
    }
    if (message.length > 800) {
      sendError(res, 400, 'Pesan maksimal 800 karakter.');
      return true;
    }

    const companionRow = getOrCreateCompanion(db, user.id);
    const personaId = companionRow.active_persona;
    const now = new Date().toISOString();

    const userMsgRes = db
      .prepare(
        `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
         VALUES (?, ?, 'user', ?, NULL, ?)`
      )
      .run(user.id, personaId, message, now);

    const existingMemories = db
      .prepare(
        `SELECT id, category, fact, source, created_at
         FROM memories WHERE user_id = ? ORDER BY id DESC`
      )
      .all(user.id);

    const candidates = extractMemoryCandidates(message, existingMemories);
    const newMemories = [];
    const insertMem = db.prepare(
      `INSERT INTO memories (user_id, category, fact, source, created_at)
       VALUES (?, ?, ?, 'auto', ?)`
    );

    for (const candidate of candidates) {
      const memRes = insertMem.run(user.id, candidate.category, candidate.fact, now);
      newMemories.push({
        id: Number(memRes.lastInsertRowid),
        category: candidate.category,
        fact: candidate.fact,
        source: 'auto',
        createdAt: now
      });
    }

    const allMemories = [...newMemories, ...existingMemories.map(formatMemory)];

    const activeFocus = db
      .prepare(
        `SELECT id, goal, duration_sec, ends_at
         FROM focus_sessions WHERE user_id = ? AND status = 'active'
         ORDER BY started_at DESC LIMIT 1`
      )
      .get(user.id);

    const recentHistory = db
      .prepare(
        `SELECT role, content FROM messages WHERE user_id = ? ORDER BY id DESC LIMIT 8`
      )
      .all(user.id)
      .reverse();

    const generated = await generateCompanionReply({
      personaId,
      userName: user.displayName,
      message,
      memories: allMemories,
      activeFocus: activeFocus || null,
      history: recentHistory,
      extractedFacts: newMemories
    });

    const replyTime = new Date().toISOString();
    const assistantMsgRes = db
      .prepare(
        `INSERT INTO messages (user_id, persona, role, content, emotion, created_at)
         VALUES (?, ?, 'assistant', ?, ?, ?)`
      )
      .run(user.id, personaId, generated.reply, generated.emotion, replyTime);

    const nextAffinity = Number(companionRow.affinity_score || 0) + 3;
    const nextBondLevel = Math.floor(nextAffinity / 50) + 1;

    db.prepare(
      `UPDATE user_companions
       SET affinity_score = ?, bond_level = ?, current_mood = ?, updated_at = ?
       WHERE user_id = ?`
    ).run(nextAffinity, nextBondLevel, generated.emotion, replyTime, user.id);

    const updatedCompanion = getOrCreateCompanion(db, user.id);

    sendJson(res, 200, {
      userMessage: {
        id: Number(userMsgRes.lastInsertRowid),
        persona: personaId,
        role: 'user',
        content: message,
        emotion: 'calm',
        createdAt: now
      },
      assistantMessage: {
        id: Number(assistantMsgRes.lastInsertRowid),
        persona: personaId,
        role: 'assistant',
        content: generated.reply,
        emotion: generated.emotion,
        createdAt: replyTime
      },
      companion: formatCompanion(updatedCompanion),
      newMemories,
      engine: generated.engine
    });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/companion/memories') {
    const memories = db
      .prepare(
        `SELECT id, category, fact, source, created_at
         FROM memories WHERE user_id = ? ORDER BY id DESC`
      )
      .all(user.id)
      .map(formatMemory);

    sendJson(res, 200, { memories });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/companion/memories') {
    const body = await readJsonBody(req);
    const fact = String(body.fact || '').trim();
    const rawCategory = String(body.category || 'catatan').trim().toLowerCase();
    const allowedCategories = new Set(['profil', 'preferensi', 'belajar', 'target', 'proyek', 'catatan']);
    const category = allowedCategories.has(rawCategory) ? rawCategory : 'catatan';

    if (!fact || fact.length < 3) {
      sendError(res, 400, 'Fakta memori minimal 3 karakter.');
      return true;
    }
    if (fact.length > 200) {
      sendError(res, 400, 'Fakta memori maksimal 200 karakter.');
      return true;
    }

    const now = new Date().toISOString();
    const result = db
      .prepare(
        `INSERT INTO memories (user_id, category, fact, source, created_at)
         VALUES (?, ?, ?, 'manual', ?)`
      )
      .run(user.id, category, fact, now);

    sendJson(res, 201, {
      memory: {
        id: Number(result.lastInsertRowid),
        category,
        fact,
        source: 'manual',
        createdAt: now
      }
    });
    return true;
  }

  const deleteMatch = pathname.match(/^\/api\/companion\/memories\/(\d+)$/);
  if (req.method === 'DELETE' && deleteMatch) {
    const memoryId = Number(deleteMatch[1]);
    const result = db
      .prepare('DELETE FROM memories WHERE id = ? AND user_id = ?')
      .run(memoryId, user.id);

    if (Number(result.changes) === 0) {
      sendError(res, 404, 'Memori tidak ditemukan.');
      return true;
    }

    sendJson(res, 200, { ok: true, id: memoryId });
    return true;
  }

  return false;
}
