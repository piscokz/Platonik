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
