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

## 2026-12-26

1. **`[x] Dipilih & Dikerjakan (2026-12-26)` — Capsule Vault (Time-Locked Letter, Reflection & Goal Accountability)**
   - **Kategori**: Refleksi Pribadi · Produktivitas · Keamanan Data Server
   - **Deskripsi**: Modul kapsul waktu digital editorial di mana pengguna menyegel surat, komitmen, atau refleksi pribadi dengan stempel lilin virtual (*wax seal*), tag tema, dan companion penerima (*Sora*, *Kai*, *Hana*). Di server, isi surat dikunci secara ketat dan API menolak memberikan konten teks sampai timestamp server (`NOW()`) melewati waktu buka (`unlocks_at`). Saat waktu buka tiba, pengguna membuka segel, companion memberikan balasan reflektif personal berbasis memori, pengguna memperoleh +20 Reflection XP, dan perayaan pembukaan disiarkan secara real-time ke Live Lounge melalui SSE.
   - **Alasan tidak bisa di GitHub Pages**: Mengharuskan penegakan waktu buka otoritatif di sisi server (*server-authoritative time-lock*). Situs statis seperti GitHub Pages tidak dapat merahasiakan konten dari client-side DevTools atau memvalidasi jam sistem anti-tamper. Memerlukan autentikasi sesi, isolasi per `user_id` di database, kalkulasi XP, dan siaran real-time ke lounge.
   - **Skema**: [2026-12-26-capsule-vault.md](docs/schemas/2026-12-26-capsule-vault.md)

2. **`[ ] Backlog` — Webhook Habit & Bookmark Collector (External Ingestion & Tokenized Webhooks)**
   - **Kategori**: Produktivitas · Otomasi Eksternal
   - **Deskripsi**: Endpoint webhook HTTP `POST` bertoken privat per pengguna (`/api/webhooks/inbox/:token`) yang dapat menerima payload JSON dari Telegram bot, iOS Shortcuts, atau cron curl untuk mencatat kebiasaan harian, tautan referensi, atau log cepat tanpa perlu membuka web UI, lengkap dengan ekstraksi OpenGraph server-side.
   - **Alasan tidak bisa di GitHub Pages**: GitHub Pages hanya melayani file statis dan tidak dapat menerima request HTTP `POST`, memverifikasi bearer/url secret token, maupun melakukan server-side HTTP request ke URL luar untuk scraping metadata.

3. **`[ ] Backlog` — Platonik Arena (Live Multiplayer Trivia & Study Showdown)**
   - **Kategori**: Komunitas · Interaktif / Gamifikasi Real-Time
   - **Deskripsi**: Arena tantangan kuis pengetahuan dan studi bareng secara real-time dengan room multiplayer, timer countdown tersinkronisasi server, kunci jawaban terlindungi di database backend, dan papan peringkat instan via SSE.
   - **Alasan tidak bisa di GitHub Pages**: Kunci jawaban dan kalkulasi skor wajib terlindung di server agar tidak dapat diinspeksi di browser, serta state pergantian ronde membutuhkan koordinasi server terpusat.

4. **`[ ] Backlog` — Soundscape Studio & Ambient Mixer (Server Presets & Synced Lounge Audio)**
   - **Kategori**: Audio/Fokus · Pengalaman Sensorik
   - **Deskripsi**: Mixer suara latar (hujan kafe Tokyo, perapian malam, gemerisik buku perpustakaan) dengan penyimpanan konfigurasi volume multi-channel persisten di database, preset kustom terbagikan antar pengguna, dan mode ambient tersinkronisasi dengan ruang lounge.
   - **Alasan tidak bisa di GitHub Pages**: Memerlukan persistensi konfigurasi multi-layer di database per akun, validasi integritas preset audio, dan broadcast pergantian suasana room bersama melalui event stream server.

5. **`[ ] Backlog` — Companion Dialogue Canvas & Interactive Visual Journal**
   - **Kategori**: AI/Virtual Companion · Narasi Interaktif
   - **Deskripsi**: Kanvas jurnal dialog bercabang di mana pengguna dan companion menulis narasi refleksi harian bersama dengan pilihan jalur keputusan (*branching choices*), pencatatan state emosi di database, dan pembuatan epilog harian otomatis via LLM backend.
   - **Alasan tidak bisa di GitHub Pages**: Pohon dialog, riwayat pilihan interaktif, dan state afinitas disimpan terisolasi di database server, serta pemrosesan generasi narasi aman melalui API server tanpa membocorkan API key.

