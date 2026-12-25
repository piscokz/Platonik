# Platonik — Backlog Ide Harian

Dokumen ini mencatat daftar ide modul *full-stack* interaktif untuk platform **Platonik** yang dibuat setiap hari (09:00 WIB). Setiap ide **wajib** memanfaatkan kemampuan server-side yang tidak dapat dijalankan di hosting statis seperti GitHub Pages.

---

## 2026-12-24

1. **`[x] Dipilih & Dikerjakan (2026-12-24)` — Platonik Core + Companion Focus Lounge**
   - **Kategori**: AI/Virtual Companion · Produktivitas · Komunitas Real-Time
   - **Deskripsi**: Pondasi utama platform Platonik berupa studio pendamping fokus (*Sora*, *Kai*, *Hana*) dengan sesi autentikasi server, memori jangka panjang & *bond affinity* persisten di database, proxy API Gemini opsional di server, timer Pomodoro yang otoritatif di sisi server, serta *Live Focus Lounge* berbasis SSE agar pengguna bisa merayakan milestone dan saling memberi semangat secara *real-time*.
   - **Alasan tidak bisa di GitHub Pages**: Memerlukan autentikasi sesi `HttpOnly`, penyimpanan database terisolasi per pengguna, proxy secret API AI tanpa bocor ke browser, validasi waktu/XP di server, dan koneksi *streaming* Server-Sent Events (SSE) lintas pengguna.
   - **Skema**: [2026-12-24-companion-focus-lounge.md](docs/schemas/2026-12-24-companion-focus-lounge.md)

2. **`[ ] Backlog` — Live Watch-Party & Co-Study Sync Room**
   - **Kategori**: Komunitas Real-Time · Hiburan & Belajar
   - **Deskripsi**: Ruang belajar bareng atau diskusi anime dengan kode undangan unik, timer & daftar putar tersinkronisasi, serta voting topik diskusi secara live.
   - **Alasan tidak bisa di GitHub Pages**: Membutuhkan state *room* terpusat di server, otorisasi host vs peserta, dan sinkronisasi *real-time* lintas perangkat.

3. **`[x] Dipilih & Dikerjakan (2026-12-25)` — Capsule Vault (Time-Locked Letter & Goal Accountability)**
   - **Kategori**: Produktivitas · Refleksi Diri
   - **Deskripsi**: Pengguna menulis surat refleksi atau komitmen target masa depan yang disegel secara kriptografis dan dikunci di server (`server-enforced time-lock`). Kapsul baru bisa dibuka ketika timestamp otoritatif server melewati waktu buka (`unlocks_at`). Dilengkapi saksi pendamping (*companion witness reflection*), perayaan pembukaan, kenaikan Bond Affinity XP (+15 XP), dan siaran milestone perayaan ke *Live Lounge* via SSE.
   - **Alasan tidak bisa di GitHub Pages**: Situs statis tidak dapat menegakkan kunci waktu yang aman (pengguna bisa memanipulasi jam lokal atau melihat isi surat di inspeksi network DevTools jika payload sudah dikirim). Memerlukan backend database yang menyembunyikan `content` rahasia hingga syarat waktu server terpenuhi.
   - **Skema**: [2026-12-25-capsule-vault.md](docs/schemas/2026-12-25-capsule-vault.md)

4. **`[ ] Backlog` — Platonik Arena (Live Multiplayer Trivia & Speed Quiz)**
   - **Kategori**: Komunitas · Interaktif / Game
   - **Deskripsi**: Arena kuis cepat tepat (anime, teknologi, budaya Jepang, pengetahuan umum) dengan room live, buzzer real-time, dan leaderboard persisten anti-curang.
   - **Alasan tidak bisa di GitHub Pages**: Kunci jawaban, timer, dan perhitungan skor wajib disimpan dan divalidasi di server agar tidak mudah diintip lewat DevTools.

5. **`[ ] Backlog` — Webhook Habit & Bookmark Inbox**
   - **Kategori**: Produktivitas · Otomasi Eksternal
   - **Deskripsi**: Endpoint webhook HTTP `POST` bertoken khusus agar pengguna bisa mengirim tautan artikel, catatan cepat, atau log kebiasaan dari bot Telegram/Discord langsung ke ruang Platonik mereka.
   - **Alasan tidak bisa di GitHub Pages**: GitHub Pages tidak dapat menerima request HTTP `POST`/webhook dari layanan luar maupun memverifikasi signature token secara privat.

---

## 2026-12-25

1. **`[ ] Backlog` — Reflective Mood Journal & Emotional Heatmap with Companion Synthesis**
   - **Kategori**: Refleksi · Analisis Data · AI Companion
   - **Deskripsi**: Jurnal refleksi harian terstruktur dengan pelacakan mood (skala 1-5, warna emosi, tag energi tubuh/mental), visualisasi heatmap grid kalender tahunan/bulanan yang diagregasi melalui query SQL server (`COUNT`, `AVG`, `GROUP BY`), serta sintesis empati dari companion aktif (Sora/Kai/Hana) yang memberikan saran pemulihan energi mingguan berdasarkan riwayat jurnal dan sesi fokus.
   - **Alasan tidak bisa di GitHub Pages**: Memerlukan penyimpanan database relasional yang terlindungi sesi autentikasi, agregasi analitik efisien di backend SQL, dan proxy analisis AI tanpa mengekspos API key ke browser.

2. **`[ ] Backlog` — Platonik Questboard & Guild Habit Bounties**
   - **Kategori**: Gamifikasi · Komunitas Produktivitas
   - **Deskripsi**: Papan misi harian dan bounty mingguan otomatis (misal: "Selesaikan 2 sesi fokus pagi", "Kunci 1 target di Capsule Vault", "Beri 3 cheers di Live Lounge") dengan reward Stardust/Gems, validasi progres anti-manipulasi di server, dan gelar profil persisten.
   - **Alasan tidak bisa di GitHub Pages**: Rotasi quest harian membutuhkan penjadwalan server yang konsisten, verifikasi event aktivitas nyata di backend (mencegah klaim fiktif lewat modifikasi JS browser), dan database reward terisolasi.

3. **`[ ] Backlog` — Collaborative Ambient Soundscape Studio**
   - **Kategori**: Produktivitas Audio · Media Server
   - **Deskripsi**: Audio mixer multi-track (Lofi rain, Kyoto temple bell, night fireplace, coffee shop) dengan preset audio tersimpan di database pengguna, serta sinkronisasi soundscape lounge secara live di mana room host dapat menyelaraskan suasana audio ke semua pengunjung lounge.
   - **Alasan tidak bisa di GitHub Pages**: Penyimpanan preset kustom di database akun, otorisasi hak siar host vs pendengar, dan distribusi state konfigurasi audio real-time via server hub.

4. **`[ ] Backlog` — Anonymous Oceanic Bottle Exchange (Platonik Drift)**
   - **Kategori**: Komunitas Asinkron · Kesejahteraan Mental
   - **Deskripsi**: Pengguna dapat menulis pesan penyemangat atau perenungan tanpa nama yang dimasukkan ke dalam botol kaca digital dan dilarung ke laut virtual. Server memoderasi konten dasar, mengacak algoritma distribusi, dan menyampaikannya ke pengguna lain saat mereka membuka pantai virtual Platonik, lengkap dengan opsi balasan apresiasi anonim.
   - **Alasan tidak bisa di GitHub Pages**: Memerlukan database tersentralisasi untuk pool botol, algoritma penugasan acak di server, rate limiting anti-spam di backend, dan penanganan status pesan tersampaikan/terbaca.

5. **`[ ] Backlog` — Spaced Repetition Flashcard Studio (SM-2 Study Engine)**
   - **Kategori**: Pembelajaran · Produktivitas
   - **Deskripsi**: Studio penghafalan materi belajar berbasis algoritma Spaced Repetition (SuperMemo SM-2) dengan interval pengulangan yang dihitung secara matematis di server, tracking histori retensi kartu per pengguna, serta kemampuan berbagi dek belajar dengan pengguna lain di komunitas.
   - **Alasan tidak bisa di GitHub Pages**: Penjadwalan tanggal kaji ulang (*due date*) memerlukan kalkulasi interval waktu dan penyimpanan state kartu di database server, serta pemisahan hak akses dek privat dan publik.
