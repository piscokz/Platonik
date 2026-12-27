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

## 2026-12-27

1. **`[x] Dipilih & Dikerjakan (2026-12-27)` — Capsule Vault (Time-Locked Reflection & Letter Escrow)**
   - **Kategori**: Produktivitas · Refleksi Emosional · Kripto-Kronologis
   - **Deskripsi**: Brankas kapsul waktu digital personal dan pertemanan di mana pengguna dapat menyegel surat, resolusi akhir tahun, janji target, atau pesan rahasia yang dikunci secara mutlak di sisi server. Konten pesan sepenuhnya di-redact (`content: null`) oleh server dan tidak dapat diakses siapapun hingga timestamp server melewati batas pembukaan (`unlock_at`). Menyediakan fitur segel warna lilin (*wax seal*), kategori (resolusi, prediksi, surat untuk diri masa depan), refleksi pembukaan (*unseal reflection*), reaksi afeksi dari companion (*Sora/Kai/Hana*), serta status publikasi/berbagi kapsul.
   - **Alasan tidak bisa di GitHub Pages**: Hosting statis tidak memiliki jam otoritatif server. Pada aplikasi statis murni, manipulasi jam klien (client clock spoofing) atau inspeksi payload JSON di browser dapat dengan mudah membongkar isi kapsul sebelum waktunya. Di Platonik, server bertindak sebagai *escrow* waktu terpercaya: query database memfilter atau meredact pesan secara ketat (`403 Capsule is still time-locked`) hingga jam server (`Date.now() >= unlock_at`) terpenuhi.
   - **Skema**: [2026-12-27-capsule-vault.md](docs/schemas/2026-12-27-capsule-vault.md)

2. **`[ ] Backlog` — Platonik Ambient Soundscape Mixer & Synchronized Studio**
   - **Kategori**: Audio/Produktivitas Real-Time · Kolaborasi
   - **Deskripsi**: Studio audio ambient lo-fi dan suara alam (hujan Kyoto, vinyl kafe, malam Shinjuku) dengan sinkronisasi multi-pengguna via SSE. Pengguna dapat meracik volume layer audio, menyimpan resep preset ke database cloud, dan mendengarkan soundscape yang sama bersama rekan satu sesi fokus.
   - **Alasan tidak bisa di GitHub Pages**: Membutuhkan sinkronisasi state room audio terpusat di server, persistensi preset racikan ke database lintas sesi/perangkat, dan kontrol otorisasi host room.

3. **`[ ] Backlog` — Webhook Habit & External Log Inbox**
   - **Kategori**: Produktivitas · Integrasi & Otomasi Eksternal
   - **Deskripsi**: Endpoint webhook HTTP `POST /api/webhooks/inbox/:token` privat untuk menerima log aktivitas harian, git commits, atau catatan kilat dari bot Telegram, Discord bot, atau GitHub Actions langsung ke timeline dan memori companion pengguna.
   - **Alasan tidak bisa di GitHub Pages**: GitHub Pages murni statis, tidak mampu mendengarkan atau memproses request HTTP `POST` dari webhook eksternal, tidak dapat memverifikasi *secret signature*, dan tidak memiliki database untuk menyimpan log payload.

4. **`[ ] Backlog` — Platonik Arena (Live Multiplayer Trivia & Fast Buzzer)**
   - **Kategori**: Komunitas Interaktif · Game Edukasi
   - **Deskripsi**: Arena kuis interaktif real-time dengan sistem ruang tanding, timer per soal berbasis milidetik server, tombol buzzer kompetitif, dan kalkulasi skor anti-cheat.
   - **Alasan tidak bisa di GitHub Pages**: Seluruh kunci jawaban, validasi timestamp respon jawaban, dan skor harus dihitung di backend terpercaya agar tidak bisa dicurangi melalui DevTools.

5. **`[ ] Backlog` — Smart Habit Tracker with Companion Streak Protection**
   - **Kategori**: Kebiasaan Harian · Gamifikasi & Companion
   - **Deskripsi**: Pelacak kebiasaan harian dengan validasi rentang waktu server, kalkulasi streak otomatis berbasis timezone pengguna, serta mekanisme "Companion Streak Freeze/Rescue" di mana companion memberikan tantangan mini refleksi untuk menyelamatkan streak yang terancam putus.
   - **Alasan tidak bisa di GitHub Pages**: Membutuhkan logika reset harian berbasis cron/server timezone, database transaksional untuk streak history, dan kalkulasi status streak yang terisolasi dari manipulasi waktu lokal klien.

