import crypto from 'node:crypto';

export const VALID_CATEGORIES = [
  'resolusi',
  'surat_masa_depan',
  'prediksi',
  'catatan_rahasia',
  'target_karir'
];

export const VALID_SEAL_COLORS = [
  'ruby',
  'amber',
  'emerald',
  'sapphire',
  'indigo',
  'obsidian'
];

export function generateCapsuleId() {
  return `cap_${crypto.randomBytes(6).toString('hex')}`;
}

export function formatCapsule(row, serverNowMs = Date.now(), isOwner = true) {
  const unlockMs = Date.parse(row.unlock_at);
  const isLocked = serverNowMs < unlockMs;
  const isUnsealed = Number(row.is_unsealed) === 1;
  const isPublic = Number(row.is_public) === 1;
  const timeRemainingSec = isLocked ? Math.max(0, Math.ceil((unlockMs - serverNowMs) / 1000)) : 0;

  // STRICT SECURITY: Redact content if still time-locked on server
  let content = null;
  if (!isLocked) {
    if (isOwner || isPublic) {
      content = row.content;
    }
  }

  return {
    id: row.id,
    title: row.title,
    category: row.category,
    sealColor: row.seal_color,
    isLocked,
    isUnsealed,
    timeRemainingSec,
    createdAt: row.created_at,
    unlockAt: row.unlock_at,
    unsealedAt: row.unsealed_at || null,
    isPublic,
    content,
    reflection: row.reflection || null,
    companionReaction: row.companion_reaction || null,
    authorName: row.author_name || null
  };
}

export function generateCompanionCapsuleReaction({
  personaId = 'sora',
  displayName = 'Teman',
  title = '',
  category = 'resolusi',
  reflection = ''
}) {
  const cleanTitle = title ? `"${title}"` : 'kapsul waktumu';
  const hasReflection = reflection && reflection.trim().length > 0;

  if (personaId === 'kai') {
    return hasReflection
      ? `Kerja bagus telah membuka segel ${cleanTitle}, ${displayName}. Catatan refleksimu menunjukkan kedewasaan dan evaluasi yang tajam. Pertahankan fokusmu.`
      : `Waktu pembukaan ${cleanTitle} akhirnya tiba, ${displayName}. Komitmenmu menjaga janji waktu terbayar lunas. Terus maju selangkah demi selangkah.`;
  }

  if (personaId === 'hana') {
    return hasReflection
      ? `Waaaa! Selamat membuka ${cleanTitle}, ${displayName}! 🎉 Aku terharu membaca refleksimu: "${reflection.slice(0, 70)}...". Kamu keren banget!`
      : `Horeee! Segel lilin ${cleanTitle} akhirnya pecah! 🎉 Waktu berlalu cepat sekali, dan aku senang bisa mendampingimu sampai hari ini!`;
  }

  // Default: Sora
  return hasReflection
    ? `Waktu terasa mengalir begitu hening ya, ${displayName}... Melihat kembali ${cleanTitle} dan membaca refleksimu membuatku bangga padamu. Terima kasih telah melangkah sejauh ini.`
    : `Segel ${cleanTitle} telah terbuka dengan damai, ${displayName}. Semoga apa yang kamu tulis di masa lalu menjadi lentera untuk langkahmu ke depan.`;
}
