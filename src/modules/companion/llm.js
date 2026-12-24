import { getPersona } from './personas.js';

const MEMORY_RULES = [
  {
    category: 'profil',
    regex: /(?:nama\s+(?:aku|saya|gue|gua)|panggil\s+(?:aku|saya|gue|gua)|my\s+name\s+is)\s+(?:adalah\s+)?([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s'-]{1,32})/i,
    format: (val) => `Nama panggilan: ${cleanSnippet(val)}`
  },
  {
    category: 'preferensi',
    regex: /(?:aku|saya|gue|gua)\s+(?:suka|favorit|hobi|senang)\s+([^.,!?\n]{3,80})/i,
    format: (val) => `Menyukai ${cleanSnippet(val)}`
  },
  {
    category: 'preferensi',
    regex: /anime\s+favorit(?:ku)?\s+(?:adalah\s+|itu\s+)?([^.,!?\n]{2,60})/i,
    format: (val) => `Anime favorit: ${cleanSnippet(val)}`
  },
  {
    category: 'belajar',
    regex: /(?:lagi|sedang)\s+(?:belajar|mendalami)\s+([^.,!?\n]{3,80})/i,
    format: (val) => `Sedang belajar ${cleanSnippet(val)}`
  },
  {
    category: 'target',
    regex: /(?:target(?:ku)?|tujuan(?:ku)?|goal(?:ku)?)\s+(?:hari\s+ini\s+|adalah\s+|itu\s+)?([^.,!?\n]{3,80})/i,
    format: (val) => `Target: ${cleanSnippet(val)}`
  },
  {
    category: 'proyek',
    regex: /(?:lagi|sedang)\s+(?:mengerjakan|bikin|membuat|membangun)\s+([^.,!?\n]{3,80})/i,
    format: (val) => `Sedang mengerjakan ${cleanSnippet(val)}`
  }
];

function cleanSnippet(raw) {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[.!?,;:]+$/g, '')
    .slice(0, 90);
}

export function extractMemoryCandidates(text, existingMemories = []) {
  const input = String(text || '').trim();
  if (!input) return [];

  const existingNormalized = new Set(
    existingMemories.map((m) => String(m.fact || '').toLowerCase().trim())
  );

  // Split around " dan " only for the name clause so phrases like
  // "Nama aku Raka dan aku suka anime slice of life" capture both cleanly.
  const results = [];
  for (const rule of MEMORY_RULES) {
    const match = input.match(rule.regex);
    if (!match || !match[1]) continue;

    let captured = match[1];
    if (rule.category === 'profil') {
      captured = captured.split(/\s+(?:dan|tapi|karena|yang|aku|saya)\b/i)[0];
    }

    const fact = rule.format(captured);
    const key = fact.toLowerCase().trim();
    if (!fact || fact.length < 5 || existingNormalized.has(key)) continue;

    existingNormalized.add(key);
    results.push({ category: rule.category, fact });
  }
  return results;
}

export async function generateCompanionReply({
  personaId,
  userName,
  message,
  memories = [],
  activeFocus = null,
  history = [],
  extractedFacts = []
}) {
  const persona = getPersona(personaId);
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();

  if (apiKey) {
    const geminiResult = await callGeminiProxy({
      apiKey,
      model,
      persona,
      userName,
      message,
      memories,
      activeFocus,
      history
    });
    if (geminiResult) {
      return { ...geminiResult, engine: 'gemini' };
    }
  }

  return buildLocalPersonaReply({
    persona,
    userName,
    message,
    memories,
    activeFocus,
    extractedFacts
  });
}

async function callGeminiProxy({
  apiKey,
  model,
  persona,
  userName,
  message,
  memories,
  activeFocus,
  history
}) {
  const memoryBlock =
    memories.length > 0
      ? memories.slice(0, 12).map((m) => `- [${m.category}] ${m.fact}`).join('\n')
      : '- Belum ada catatan memori.';

  const focusBlock = activeFocus
    ? `Pengguna sedang dalam sesi fokus "${activeFocus.goal}" (${Math.max(0, Math.ceil((Date.parse(activeFocus.ends_at) - Date.now()) / 60000))} menit tersisa).`
    : 'Tidak ada sesi fokus aktif saat ini.';

  const recentTurns = history
    .slice(-6)
    .map((m) => `${m.role === 'user' ? userName : persona.name}: ${m.content}`)
    .join('\n');

  const prompt = [
    persona.systemPrompt,
    `Nama tampilan pengguna: ${userName}.`,
    `Memori yang kamu ingat:\n${memoryBlock}`,
    `Konteks sesi fokus: ${focusBlock}`,
    recentTurns ? `Riwayat singkat:\n${recentTurns}` : '',
    `Pesan terbaru pengguna: ${message}`,
    'Jawab HANYA dalam JSON valid tanpa markdown fence dengan format: {"reply":"string singkat 1-3 kalimat hangat & relevan","emotion":"calm|happy|focused|cheering|thoughtful"}'
  ]
    .filter(Boolean)
    .join('\n\n');

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.75,
          responseMimeType: 'application/json'
        }
      }),
      signal: controller.signal
    });

    if (!response.ok) return null;
    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText);
    const allowedEmotions = new Set(['calm', 'happy', 'focused', 'cheering', 'thoughtful']);
    if (!parsed.reply || typeof parsed.reply !== 'string') return null;

    return {
      reply: parsed.reply.trim().slice(0, 600),
      emotion: allowedEmotions.has(parsed.emotion) ? parsed.emotion : 'calm'
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function buildLocalPersonaReply({
  persona,
  userName,
  message,
  memories,
  activeFocus,
  extractedFacts
}) {
  const lower = String(message || '').toLowerCase();
  let emotion = 'calm';
  const parts = [];

  if (extractedFacts.length > 0) {
    emotion = 'happy';
    const factSummary = extractedFacts.map((f) => `"${f.fact}"`).join(' & ');
    if (persona.id === 'kai') {
      parts.push(`Oke, sudah aku catat ke memori server: ${factSummary}.`);
    } else if (persona.id === 'hana') {
      parts.push(`Yeay, makasih sudah cerita! Aku simpan di memori: ${factSummary}.`);
    } else {
      parts.push(`Siap, aku ingat itu ya: ${factSummary}.`);
    }
  }

  if (/(capek|lelah|burnout|stres|pusing|ngantuk)/i.test(lower)) {
    emotion = 'thoughtful';
    parts.push(
      persona.id === 'hana'
        ? 'Kalau lagi penuh, tarik napas dulu sebentar ya. Minum air putih dan pilih satu langkah paling kecil dulu.'
        : 'Wajar kok merasa penuh. Coba pecah tugasmu jadi sesi pendek 15 menit, lalu istirahat singkat tanpa rasa bersalah.'
    );
  } else if (/(selesai|berhasil|kelar|done|mantap|hore)/i.test(lower)) {
    emotion = 'cheering';
    parts.push(
      `Keren banget, ${userName}! Progres kecil yang konsisten selalu kerasa hasilnya. Mau istirahat sejenak atau lanjut target berikutnya?`
    );
  } else if (/(fokus|belajar|pomodoro|skripsi|coding|proyek|project|tugas)/i.test(lower)) {
    emotion = 'focused';
    if (activeFocus) {
      const minsLeft = Math.max(
        1,
        Math.ceil((Date.parse(activeFocus.ends_at) - Date.now()) / 60000)
      );
      parts.push(
        `Sesi fokusmu untuk "${activeFocus.goal}" masih berjalan (sekitar ${minsLeft} menit lagi). Fokus satu hal ini dulu, aku temani di sini.`
      );
    } else {
      parts.push(
        persona.id === 'kai'
          ? 'Kalau mau langsung eksekusi, tulis target spesifiknya di panel Sesi Fokus sebelah kanan lalu mulai timer 25 menit.'
          : 'Sip! Tentukan satu target kecil di panel Sesi Fokus biar kita mulai bareng dengan ritme yang enak.'
      );
    }
  } else if (/(ide|brainstorm|rekomendasi|bingung|mulai dari mana)/i.test(lower)) {
    emotion = 'thoughtful';
    parts.push(
      persona.id === 'hana'
        ? 'Coba kita mulai dari versi paling sederhana dulu! Dari semua hal di kepalamu, mana yang paling bikin penasaran buat dicoba hari ini?'
        : 'Langkah paling efektif: pilih satu output kecil yang bisa selesai dalam 25 menit, lalu iterasi setelah itu.'
    );
  } else if (/(halo|hai|hi|pagi|siang|sore|malam)/i.test(lower) && parts.length === 0) {
    emotion = 'happy';
    parts.push(
      `Halo ${userName}! ${persona.id === 'kai' ? 'Sudah siap ngulik hari ini?' : 'Gimana kabar dan energimu sekarang?'}`
    );
  }

  if (parts.length === 0) {
    const remembered = memories[0];
    if (remembered && Math.random() < 0.45) {
      parts.push(
        `Aku masih ingat catatanmu soal "${remembered.fact}". Kalau mau kita sambungkan dengan yang kamu ceritakan barusan, aku siap bantu bahas atau langsung masuk sesi fokus.`
      );
    } else if (persona.id === 'kai') {
      parts.push(
        'Menarik. Supaya lebih konkret, bagian mana yang jadi prioritas utama buat diselesaikan paling dulu?'
      );
    } else if (persona.id === 'hana') {
      parts.push(
        'Aku suka cara kamu memikirkan itu! Mau kita jadikan target fokus singkat atau lanjut ngobrol santai dulu?'
      );
    } else {
      parts.push(
        'Aku menyimak. Ceritakan saja langkah kecil berikutnya, atau kalau siap, kita mulai satu sesi fokus bersama.'
      );
    }
  }

  return {
    reply: parts.join(' '),
    emotion,
    engine: 'local-persona'
  };
}
