export function generateSealWitnessNote(personaId, { title, category = 'refleksi', moodTag = 'tenang' } = {}) {
  const p = String(personaId || 'sora').toLowerCase();
  const cat = String(category || 'refleksi').toLowerCase();

  if (p === 'kai') {
    if (cat === 'tujuan') {
      return `Kai mencatat stempel waktu server untuk target "${title}". Rencana telah terarsip rapi; mari kita buktikan eksekusinya saat segel terbuka nanti.`;
    }
    if (cat === 'janji') {
      return `Kai mengunci komitmen "${title}". Konsistensi adalah kunci, dan server ini akan menjaga janjimu tanpa goyah.`;
    }
    return `Kai memverifikasi segel kapsul "${title}". Catatan tersimpan dengan status terproteksi hingga timestamp server terpenuhi.`;
  }

  if (p === 'hana') {
    if (cat === 'tujuan') {
      return `Hana membubuhi segel keemasan untuk impian "${title}"! Tetap bersemangat, Hana yakin kamu pasti bisa mencapainya! ✨`;
    }
    if (cat === 'rahasia') {
      return `Ssshh... rahasia di dalam "${title}" sudah Hana simpan rapat di dalam kotak hati. Aman bersamaku sampai hari bahagia itu tiba! 🌸`;
    }
    return `Hana menyegel kapsul "${title}" dengan pita harapan penuh warna. Aku nggak sabar melihat senyummu saat membukanya nanti! ✨`;
  }

  // Default: Sora
  if (cat === 'tujuan') {
    return `Sora mengunci surat target "${title}" dengan ketenangan. Berjalanlah langkah demi langkah; waktu akan menyambut keberhasilanmu.`;
  }
  if (cat === 'refleksi') {
    return `Sora menjadi saksi perenungan "${title}". Bernafaslah perlahan, pesan berharga untuk dirimu di masa depan telah tersimpan damai.`;
  }
  return `Sora menjadi saksi segel kapsul "${title}". Surat ini tersimpan aman di server sampai saatnya kamu membukanya kembali.`;
}

export function generateUnlockCelebration(personaId, { title, category = 'refleksi' } = {}) {
  const p = String(personaId || 'sora').toLowerCase();

  if (p === 'kai') {
    return `Timestamp server telah terpenuhi dan segel kriptografis berhasil diurai. Selamat atas perjalanan konsistenmu hingga membuka "${title}"! (+15 Bond XP)`;
  }
  if (p === 'hana') {
    return `Yayy! Waktunya tiba dan segel kapsul "${title}" resmi terbuka! Sungguh momen yang membahagiakan, Hana bangga banget sama perjuanganmu! ✨ (+15 Bond XP)`;
  }
  return `Selamat! Kunci waktu telah terbuka dengan damai. Sora bersyukur bisa menemanimu sampai di hari pembukaan surat "${title}" ini. (+15 Bond XP)`;
}
