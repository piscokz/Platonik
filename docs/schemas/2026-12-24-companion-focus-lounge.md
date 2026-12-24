# Skema Teknis — Platonik Core + Companion Focus Lounge

- **Tanggal**: 2026-12-24
- **Branch**: `daily/2026-12-24-companion-focus-lounge`
- **Status**: Implementasi Hari ke-1

---

## 1. Tujuan & Alasan Non-GitHub-Pages

Membangun pondasi arsitektur modular platform **Platonik** sekaligus modul perdana **Companion Focus Lounge**, yaitu ruang kerja interaktif yang menggabungkan teman virtual bergaya editorial anime (*Sora*, *Kai*, *Hana*), pencatatan memori jangka panjang lintas sesi, timer fokus tersinkronisasi server, dan *Live Lounge* komunitas.

**Mengapa tidak dapat dijalankan di GitHub Pages?**
1. **Autentikasi & Sesi Privat**: Login/register/guest memakai password hashing (`scrypt`) dan cookie `HttpOnly` (`platonik_session`) yang divalidasi di server.
2. **Isolasi Data & Memori Persisten**: Riwayat chat, fakta memori, progres *bond level*, dan riwayat sesi fokus disimpan di database server (`node:sqlite`, siap ditingkatkan ke Cloud SQL PostgreSQL) dengan validasi kepemilikan `user_id`.
3. **Server-Side AI Proxy**: Pemanggilan `GEMINI_API_KEY` (opsional) hanya dilakukan di backend sehingga rahasia tidak pernah terekspos ke browser.
4. **Server-Authoritative Focus Timer & XP**: `ends_at` dan penambahan *affinity XP* dihitung dan divalidasi server agar tahan *reload* dan tidak mudah dimanipulasi di client.
5. **Streaming Real-Time (SSE)**: *Live Focus Lounge* menyiarkan jumlah pengguna online, *milestone* sesi fokus selesai, dan pesan *cheer* secara *real-time* melalui `GET /api/lounge/stream`.

---

## 2. Arsitektur Sistem

```text
┌───────────────────────────────────────────────────────────────────┐
│                        Browser (public/)                          │
│  Auth Gate (Register / Login / Guest 1-Klik)                      │
│  Top Nav: Companion & Fokus | Memori | Live Lounge                │
│  - Fetch REST API (cookie HttpOnly)                               │
│  - EventSource('/api/lounge/stream')                              │
└───────────────────────────────┬───────────────────────────────────┘
                                │ HTTP / JSON & SSE
┌───────────────────────────────▼───────────────────────────────────┐
│                  Node.js 22 HTTP Server (src/app.js)              │
│  ┌──────────────┐ ┌──────────────┐ ┌───────────┐ ┌──────────────┐ │
│  │ auth module  │ │ companion    │ │ focus     │ │ lounge + SSE │ │
│  │ scrypt/cookie│ │ memory+LLM   │ │ timer+XP  │ │ hub broadcast│ │
│  └──────┬───────┘ └──────┬───────┘ └─────┬─────┘ └──────┬───────┘ │
└─────────┼────────────────┼───────────────┼──────────────┼─────────┘
          ▼                ▼               ▼              ▼
┌───────────────────────────────┐  ┌────────────────────────────────┐
│  PostgreSQL (pg) / SQLite     │  │ Opsional: Gemini REST API      │
│  users, sessions, memories,   │  │ (dipanggil server-side jika    │
│  user_companions, messages,   │  │  GEMINI_API_KEY tersedia;      │
│  focus_sessions, lounge_events│  │  fallback lokal otomatis)      │
└───────────────────────────────┘  └────────────────────────────────┘
```

---

## 3. Skema Database (`src/db/database.js`)

Seluruh tabel menggunakan adapter async *dual-driver* yang otomatis memakai **PostgreSQL (`pg`)** saat `DATABASE_URL` atau `CLOUD_SQL_CONNECTION_NAME` tersedia (menggunakan `BIGSERIAL PRIMARY KEY`), dan fallback ke **SQLite (`node:sqlite`, `PRAGMA foreign_keys = ON`, `WAL`)** untuk lokal/testing:

- **`users`**: `id` (PK), `username` (UNIQUE), `display_name`, `password_hash`, `is_guest`, `created_at`
- **`sessions`**: `token` (PK), `user_id` (FK → `users.id`), `expires_at`, `created_at`
- **`user_companions`**: `user_id` (PK/FK → `users.id`), `active_persona` (`sora`/`kai`/`hana`), `affinity_score`, `bond_level`, `current_mood`, `updated_at`
- **`messages`**: `id` (PK auto), `user_id` (FK), `persona`, `role` (`user`/`assistant`), `content`, `emotion`, `created_at`
- **`memories`**: `id` (PK auto), `user_id` (FK), `category`, `fact`, `source` (`auto`/`manual`), `created_at`
- **`focus_sessions`**: `id` (PK), `user_id` (FK), `goal`, `duration_sec`, `status` (`active`/`completed`/`cancelled`), `started_at`, `ends_at`, `completed_at`
- **`lounge_events`**: `id` (PK auto), `user_id` (FK SET NULL), `author_name`, `event_type` (`milestone`/`cheer`/`join`), `message`, `cheers_count`, `created_at`

---

## 4. Kontrak API

| Endpoint | Auth | Deskripsi |
| :--- | :--- | :--- |
| `GET /api/health` | Publik | Status server (`{ status: "ok", timestamp, onlineCount }`) |
| `POST /api/auth/register` | Publik | Registrasi akun baru (`username`, `password`, `displayName`) + set cookie sesi |
| `POST /api/auth/login` | Publik | Verifikasi kredensial + set cookie sesi |
| `POST /api/auth/guest` | Publik | Buat akun tamu persisten (`Tamu #XXXX`) + set cookie sesi |
| `POST /api/auth/logout` | Opsional | Hapus sesi dari DB & bersihkan cookie |
| `GET /api/auth/me` | Opsional | Kembalikan `{ user }` atau `{ user: null }` |
| `GET /api/companion/state` | Wajib | Data companion aktif, daftar persona, riwayat pesan, memori, & engine aktif |
| `POST /api/companion/persona` | Wajib | Ganti persona aktif (`sora` / `kai` / `hana`) |
| `POST /api/companion/chat` | Wajib | Simpan pesan, ekstrak fakta memori otomatis, kirim balasan, tambah +3 Affinity XP |
| `GET /api/companion/memories` | Wajib | Ambil daftar memori milik pengguna saat ini |
| `POST /api/companion/memories` | Wajib | Tambah fakta memori manual |
| `DELETE /api/companion/memories/:id` | Wajib | Hapus memori (validasi ketat kepemilikan `user_id`) |
| `GET /api/focus/state` | Wajib | Sesi aktif + `remainingSec` berbasis `serverNow`, riwayat selesai, dan total menit |
| `POST /api/focus/start` | Wajib | Mulai sesi fokus baru (`1`–`120` menit); `409` jika masih ada sesi aktif |
| `POST /api/focus/complete` | Wajib | Selesaikan sesi aktif, beri `+12` XP, tambah pesan perayaan, & siarkan milestone ke Lounge |
| `POST /api/focus/cancel` | Wajib | Batalkan sesi aktif |
| `GET /api/lounge/events` | Publik | 25 event terbaru + `onlineCount` |
| `GET /api/lounge/stream` | Publik | Stream SSE (`presence`, `milestone`, `cheer`) |
| `POST /api/lounge/cheer` | Wajib | Kirim pesan semangat baru atau tambah *cheer* ke event tertentu + broadcast SSE |

---

## 5. Integrasi Frontend & Sistem Desain

- **Arah Visual**: *Warm Japanese Stationery / Café Studio*
  - Latar kanvas: `#F7F4EE` · Permukaan: `#FFFFFF` / `#FBF9F5` · Garis tipis: `#E6DFD3`
  - Teks utama: `#1F2421` · Aksen primer (Sage Forest): `#2F6B57` · Aksen sekunder (Terracotta): `#C96442`
  - Tipografi: `Fraunces` (judul), `Plus Jakarta Sans` (antarmuka & obrolan), `JetBrains Mono` (timer & metrik)
- **Navigasi Modular**:
  - `Companion & Fokus` — potret companion, switcher persona, chat persisten, *bond progress*, dan Pomodoro timer tersinkronisasi server.
  - `Memori` — daftar fakta tersimpan per pengguna dengan kategori, tambah manual, dan hapus.
  - `Live Lounge` — penghitung pengguna online *real-time*, feed milestone & semangat, tombol cheer per milestone, serta form kirim semangat.

---

## 6. Rencana Verifikasi

1. **Automated Testing (`npm test`)**:
   - Uji `health`, guard `401`, alur `register` / `logout` / `login` / `guest`.
   - Uji switch persona, chat persisten, ekstraksi memori otomatis, dan isolasi memori lintas user.
   - Uji alur fokus (`start`, konflik `409`, `complete`, XP naik, milestone masuk lounge).
   - Uji SSE `GET /api/lounge/stream` menerima `presence` dan broadcast `cheer` secara *real-time*, lalu shutdown bersih.
2. **Verifikasi Browser End-to-End**:
   - Uji UI di browser pada server lokal sementara (guest login, render 3 potret companion, chat → memori tersimpan, timer 1 menit → selesai → milestone muncul di Live Lounge).
3. **Kesiapan Deploy**:
   - Menyertakan `Dockerfile` (`node:22-alpine`) dan `.env.example` agar siap dijalankan di Cloud Run / Antigravity Apps.
