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

3. **`[ ] Backlog` — Capsule Vault (Time-Locked Letter & Goal Accountability)**
   - **Kategori**: Produktivitas · Refleksi
   - **Deskripsi**: Pengguna menulis surat atau target untuk diri sendiri/teman yang terkunci di server dan baru bisa dibuka ketika timestamp server melewati tanggal buka.
   - **Alasan tidak bisa di GitHub Pages**: Situs statis tidak bisa menegakkan kunci waktu (*time-lock*) — pengguna bisa mengubah jam perangkat atau membaca payload di client-side.

4. **`[ ] Backlog` — Platonik Arena (Live Multiplayer Trivia & Speed Quiz)**
   - **Kategori**: Komunitas · Interaktif / Game
   - **Deskripsi**: Arena kuis cepat tepat (anime, teknologi, budaya Jepang, pengetahuan umum) dengan room live, buzzer real-time, dan leaderboard persisten anti-curang.
   - **Alasan tidak bisa di GitHub Pages**: Kunci jawaban, timer, dan perhitungan skor wajib disimpan dan divalidasi di server agar tidak mudah diintip lewat DevTools.

5. **`[ ] Backlog` — Webhook Habit & Bookmark Inbox**
   - **Kategori**: Produktivitas · Otomasi Eksternal
   - **Deskripsi**: Endpoint webhook HTTP `POST` bertoken khusus agar pengguna bisa mengirim tautan artikel, catatan cepat, atau log kebiasaan dari bot Telegram/Discord langsung ke ruang Platonik mereka.
   - **Alasan tidak bisa di GitHub Pages**: GitHub Pages tidak dapat menerima request HTTP `POST`/webhook dari layanan luar maupun memverifikasi signature token secara privat.

---

## 2026-12-28

1. **`[x] Dipilih & Dikerjakan (2026-12-28)` — Capsule Vault (Time-Locked Secret Letters & Future Reflection Engine)**
   - **Kategori**: Produktivitas · Refleksi Diri · Keamanan Server-Side
   - **Deskripsi**: Brankas surat dan target masa depan yang disegel secara kriptografis/otoritatif di sisi server. Pengguna dapat menitipkan resolusi, surat untuk diri masa depan, atau target rahasia kepada Companion (Sora/Kai/Hana). Isi surat di-redact total oleh server hingga timestamp `unlock_at` tercapai, sehingga tidak dapat diintip di client atau diakali dengan mengubah jam perangkat. Begitu terbuka, sistem memfasilitasi refleksi interaktif dan mengarsipkan hikmah ke memori jangka panjang Companion.
   - **Alasan tidak bisa di GitHub Pages**: GitHub Pages mengekspos seluruh data dan aset ke client. Tanpa server yang mengontrol akses payload secara otoritatif berdasarkan waktu server, pengguna dapat mengintip isi payload di network tab/memory atau memanipulasi waktu lokal (`Date.now()`). Server juga bertindak sebagai penjaga segel, pelacak status otomatis, dan pencatat memori persisten.
   - **Skema**: [2026-12-28-capsule-vault.md](docs/schemas/2026-12-28-capsule-vault.md)

2. **`[ ] Backlog` — Platonik Soundscape Matrix & Binaural Sync Room**
   - **Kategori**: Audio Generatif · Kolaborasi Real-Time
   - **Deskripsi**: Studio ambient multi-track (Tokyo rain, hearth fireplace, midnight cafe, white noise) yang dapat dimix dan disinkronkan ke seluruh peserta sesi fokus secara live melalui event streaming SSE.
   - **Alasan tidak bisa di GitHub Pages**: Memerlukan sinkronisasi state room multi-pengguna terpusat di server, kontrol volume master oleh host, dan penyimpanan preset audio persisten di database.

3. **`[ ] Backlog` — Webhook Habit & Quick-Capture Inbox (Telegram/Discord Gateway)**
   - **Kategori**: Otomasi Eksternal · Integrasi API
   - **Deskripsi**: Gateway webhook aman dengan token API per-pengguna untuk menangkap catatan singkat, artikel web, atau checklist harian dari bot Telegram/Discord langsung ke feed Platonik dan memori Companion.
   - **Alasan tidak bisa di GitHub Pages**: Hosting statis tidak memiliki server runtime untuk menerima HTTP `POST`/webhook pihak ketiga maupun menyimpan API key privat di database.

4. **`[ ] Backlog` — Companion Quest Board & Dynamic Affinity Milestones**
   - **Kategori**: Gamifikasi · AI Companion · Anti-Cheat
   - **Deskripsi**: Papan misi berkala (harian & mingguan) yang dihitung secara dinamis oleh server dari metrik fokus pengguna, memberikan XP bond anti-curang, gelar personal, dan dialog eksklusif pada Companion.
   - **Alasan tidak bisa di GitHub Pages**: Penghitungan XP, streak integrity, dan reset harian harus tervalidasi di backend agar tidak bisa dimanipulasi via DevTools/localStorage.

5. **`[ ] Backlog` — Platonik Live Study Duel (Pomodoro 1-on-1 Arena)**
   - **Kategori**: Real-Time Multiplayer · Produktivitas
   - **Deskripsi**: Arena adu komitmen fokus 25 menit antar dua pengguna dengan sistem taruhan Spark point, pendeteksi kehadiran via heartbeat SSE, dan auto-forfeit jika salah satu meninggalkan sesi.
   - **Alasan tidak bisa di GitHub Pages**: Membutuhkan state machine pencocokan pemain (matchmaking) di server, heartbeat connection tracking, serta transaksi database atomik untuk penyelesaian reward.

