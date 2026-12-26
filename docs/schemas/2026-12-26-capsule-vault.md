# Skema Teknis — Capsule Vault (Time-Locked Letter & Goal Accountability)

- **Tanggal**: 2026-12-26
- **Branch**: `daily/2026-12-26-capsule-vault`
- **Status**: Implementasi Hari ke-2

---

## 1. Tujuan & Alasan Non-GitHub-Pages

Modul **Capsule Vault** menghadirkan sarana refleksi dan akuntabilitas target personal bagi pengguna Platonik dalam bentuk kapsul waktu digital bergaya surat editorial Jepang (*wax-sealed letter*). Pengguna dapat menyegel surat, komitmen tujuan belajar/kerja, atau catatan emosional yang ditujukan kepada diri sendiri atau salah satu companion (*Sora*, *Kai*, *Hana*), dengan kunci waktu terproteksi hingga timestamp server melewati waktu buka yang ditentukan (`unlocks_at`).

### Mengapa fitur ini TIDAK BISA dibangun di GitHub Pages?
1. **Server-Authoritative Time-Locking**: Pada hosting statis (GitHub Pages), data disimpan di sisi client (`localStorage`/IndexedDB) atau di-bundle dalam file statis. Pengguna atau peretas dapat membuka DevTools untuk membaca teks yang disembunyikan atau memajukan jam sistem operasi lokal mereka untuk membobol proteksi waktu. Di Platonik, teks `content` disimpan di database server dan API secara tegas **menolak menyertakan isi konten** (`content: null`) selama `serverNow < unlocks_at`.
2. **Autentikasi & Isolasi Kapsul Sesi**: Setiap kapsul terikat pada `user_id` pemilik melalui cookie sesi `HttpOnly` (`platonik_session`). Pengguna lain tidak memiliki izin membaca metadata maupun membuka kapsul milik orang lain.
3. **Server-Side AI Reflection Generation**: Saat kapsul dibuka, backend memicu companion aktif untuk membaca kembali surat masa lalu bersama memori pengguna yang relevan dari tabel `memories`, lalu merumuskan respons reflektif personal yang hangat tanpa membocorkan API key AI ke browser.
4. **Validasi Waktu Otoritatif & XP Gamifikasi**: Penambahan `+20 Reflection XP` ke profil companion dan kalkulasi level ikatan (*bond level*) diverifikasi secara mutlak di database server.
5. **Penyiaran Milestone Komunitas Real-Time**: Pembukaan kapsul waktu dapat memicu event selebrasi instan ke seluruh pengguna di *Live Lounge* melalui koneksi Server-Sent Events (`GET /api/lounge/stream`).

---

## 2. Arsitektur Alur Data (Data Flow Architecture)

```text
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             Browser (public/)                                    │
│  Navigasi Tab: [Companion & Fokus] [Memori] [Live Lounge] [Kapsul Waktu (BARU)] │
│  - GET /api/capsules (daftar kapsul; jika terkunci, content = null)             │
│  - POST /api/capsules/seal (segel surat baru dengan durasi kunci)                │
│  - POST /api/capsules/:id/unlock (buka segel jika serverNow >= unlocks_at)       │
└────────────────────────────────────────┬─────────────────────────────────────────┘
                                         │ HTTP JSON (Cookie HttpOnly)
┌────────────────────────────────────────▼─────────────────────────────────────────┐
│                    Node.js 22 HTTP Server (src/app.js)                           │
│  ┌───────────────────────┐   ┌────────────────────────────────────────────────┐  │
│  │ src/lib/auth.js       │──▶│ src/modules/capsules/routes.js                 │  │
│  │ Cookie Session Guard  │   │ - Server time validation (serverNow vs unlock) │  │
│  └───────────────────────┘   │ - Data masking: content hidden when locked     │  │
│                              │ - Companion reflection generator               │  │
│                              │ - Bond XP reward (+20 XP)                      │  │
│                              └──────────────────────┬─────────────────────────┘  │
└─────────────────────────────────────────────────────┼────────────────────────────┘
                                                      │
                       ┌──────────────────────────────┴────────────────────────────┐
                       ▼                                                           ▼
         ┌───────────────────────────────┐                          ┌─────────────────────────────┐
         │ PostgreSQL / SQLite Database  │                          │ SSE Live Lounge Hub         │
         │ Tabel: time_capsules          │                          │ Broadcast milestone:        │
         │ Foreign keys -> users(id)     │                          │ "Raka membuka Kapsul Waktu!"│
         └───────────────────────────────┘                          └─────────────────────────────┘
```

---

## 3. Skema Database (Dual-Driver: SQLite & PostgreSQL)

Tabel baru ditambahkan ke `SQLITE_SCHEMA_SQL` dan `POSTGRES_SCHEMA_SQL` di `src/db/database.js`:

### Tabel: `time_capsules`
| Kolom | Tipe SQLite | Tipe PostgreSQL | Deskripsi |
| :--- | :--- | :--- | :--- |
| `id` | `TEXT PRIMARY KEY` | `TEXT PRIMARY KEY` | UUID acak format `tc_<uuid>` |
| `user_id` | `TEXT NOT NULL` | `TEXT NOT NULL` | Relasi FK ke `users(id) ON DELETE CASCADE` |
| `title` | `TEXT NOT NULL` | `TEXT NOT NULL` | Judul surat / target refleksi (maks 120 kar) |
| `content` | `TEXT NOT NULL` | `TEXT NOT NULL` | Isi rahasia surat (hanya disajikan jika sudah unlocked) |
| `persona` | `TEXT NOT NULL` | `TEXT NOT NULL` | Companion tujuan: `'sora'`, `'kai'`, `'hana'`, atau `'self'` |
| `seal_style` | `TEXT NOT NULL` | `TEXT NOT NULL` | Warna lilin stempel: `'sakura'`, `'sage'`, `'amber'`, `'indigo'` |
| `status` | `TEXT NOT NULL` | `TEXT NOT NULL` | Status siklus: `'sealed'`, `'unlocked'`, `'archived'` |
| `sealed_at` | `TEXT NOT NULL` | `TEXT NOT NULL` | Timestamp ISO saat surat disegel |
| `unlocks_at` | `TEXT NOT NULL` | `TEXT NOT NULL` | Timestamp ISO otoritatif kapan surat boleh dibuka |
| `unlocked_at` | `TEXT` | `TEXT` | Timestamp ISO saat segel resmi dibuka (null jika masih tersegel) |
| `reflection_reply` | `TEXT` | `TEXT` | Catatan/balasan reflektif dari companion saat segel dibuka |
| `created_at` | `TEXT NOT NULL` | `TEXT NOT NULL` | Timestamp ISO pembuatan rekaman |

### Indeks Performa:
```sql
CREATE INDEX IF NOT EXISTS idx_capsules_user_status ON time_capsules(user_id, status);
CREATE INDEX IF NOT EXISTS idx_capsules_unlocks_at ON time_capsules(unlocks_at);
```

---

## 4. Kontrak REST API (`src/modules/capsules/routes.js`)

Semua endpoint kapsul mewajibkan autentikasi sesi via cookie `platonik_session`.

### 1. `GET /api/capsules`
- **Deskripsi**: Mengambil seluruh kapsul milik pengguna saat ini (diurutkan berdasarkan `created_at DESC`).
- **Logika Masking Server**:
  - Jika `status === 'sealed'` dan `new Date(capsule.unlocks_at) > serverNow`:
    - `content = null`
    - `reflection_reply = null`
    - `is_locked = true`
    - `can_unlock = false`
    - `remaining_sec = Math.ceil((unlocksAt - serverNow) / 1000)`
  - Jika `new Date(capsule.unlocks_at) <= serverNow`:
    - `can_unlock = true`
    - Jika sudah dibuka (`unlocked` atau `archived`): `content` dan `reflection_reply` disajikan utuh.
- **Respons (200 OK)**:
```json
{
  "serverNow": "2026-12-26T09:00:00.000Z",
  "capsules": [
    {
      "id": "tc_9a8b7c6d-1234-5678-abcd-ef0123456789",
      "title": "Target Belajar Node.js & Arsitektur Cloud",
      "persona": "sora",
      "sealStyle": "amber",
      "status": "sealed",
      "isLocked": true,
      "canUnlock": false,
      "remainingSec": 86400,
      "sealedAt": "2026-12-26T09:00:00.000Z",
      "unlocksAt": "2026-12-27T09:00:00.000Z",
      "unlockedAt": null,
      "content": null,
      "reflectionReply": null
    }
  ]
}
```

### 2. `POST /api/capsules/seal`
- **Deskripsi**: Menyegel kapsul waktu baru.
- **Request Body**:
```json
{
  "title": "Target Kelulusan Sertifikasi",
  "content": "Aku berjanji pada diriku dan Sora untuk menyelesaikan modul ini tepat waktu...",
  "persona": "sora",
  "sealStyle": "amber",
  "unlockInSec": 300
}
```
  *(Atau menyertakan `"unlocksAt": "2026-12-27T09:00:00Z"`)*.
- **Validasi**:
  - `title` wajib ada (1-120 karakter).
  - `content` wajib ada (1-5000 karakter).
  - Durasi kunci waktu minimal 10 detik dan maksimal 365 hari ke depan.
- **Respons (201 Created)**: Mengembalikan metadata kapsul yang baru disegel.

### 3. `GET /api/capsules/:id`
- **Deskripsi**: Mengambil detail satu kapsul dengan validasi kepemilikan `user_id`.
- **Aturan Proteksi**:
  - Jika pengguna lain mengakses: `404 Not Found`.
  - Jika masih terkunci (`serverNow < unlocks_at`): `content` dan `reflectionReply` disembunyikan (`null`), dengan `isLocked: true`.

### 4. `POST /api/capsules/:id/unlock`
- **Deskripsi**: Membuka segel lilin kapsul waktu secara resmi setelah waktu tiba.
- **Aturan Keamanan Server**:
  - Jika `serverNow < unlocks_at`: kembalikan `403 Forbidden` dengan pesan error eksplisit bahwa waktu buka belum tercapai berdasarkan jam server.
- **Aksi Server Saat Sukses**:
  1. Perbarui status menjadi `'unlocked'` dan isi `unlocked_at = serverNow`.
  2. Buat tanggapan reflektif companion otomatis (berdasarkan kepribadian Sora/Kai/Hana dan memori pengguna).
  3. Berikan `+20 Affinity XP` kepada companion aktif pengguna.
  4. Siarkan event selebrasi ke `GET /api/lounge/stream`:
     `"Raka baru saja membuka Kapsul Waktu: \"Target Belajar Node.js\"!"`
- **Respons (200 OK)**:
```json
{
  "message": "Segel kapsul berhasil dibuka!",
  "capsule": {
    "id": "tc_...",
    "title": "Target Belajar Node.js",
    "content": "...",
    "reflectionReply": "...",
    "status": "unlocked",
    "isLocked": false
  },
  "awardedXp": 20,
  "companion": {
    "affinityScore": 42,
    "bondLevel": 2
  }
}
```

### 5. `POST /api/capsules/:id/archive`
- **Deskripsi**: Mengarsipkan kapsul yang sudah dibuka agar daftar utama tetap rapi.
- **Validasi**: Hanya kapsul berstatus `unlocked` yang dapat diarsipkan.

### 6. `DELETE /api/capsules/:id`
- **Deskripsi**: Menghapus kapsul secara permanen dengan validasi kepemilikan `user_id`.

---

## 5. Integrasi Antarmuka Pengguna (Frontend UI)

1. **Top Navigation**:
   Menambahkan tab `Kapsul Waktu` di navigation bar (`public/index.html`) dengan ikon stempel amplop.
2. **Desain Editorial Wax-Sealed Envelope**:
   - Kartu amplop bertekstur kertas halus dengan bayangan lembut (`box-shadow: 0 4px 20px rgba(0,0,0,0.06)`).
   - Cap lilin 3D visual (*wax seal badge*) dengan pilihan palet warna:
     - `amber`: Kuning madu antik (`#D97736`)
     - `sage`: Hijau hutan Platonik (`#2F6B57`)
     - `sakura`: Merah muda lembut (`#D95D79`)
     - `indigo`: Biru malam tenang (`#364B78`)
   - Countdown timer interaktif di sisi klien yang menghitung mundur sisa detik berdasarkan sinkronisasi waktu server (`serverNow`).
   - Tombol pembuka segel interaktif yang otomatis aktif saat hitung mundur selesai.
3. **Modal Pembuatan Kapsul**:
   - Input judul, pilihan companion, palet segel lilin, dan pemilihan durasi cepat (misal: *5 Menit (Demo Cepat)*, *1 Jam*, *24 Jam*, *7 Hari*, *30 Hari*, atau kustom kalender).
   - Area penulisan surat dengan gaya kertas buku catatan.

---

## 6. Rencana Pengujian & Verifikasi

1. **Unit & Integration Test (`test/capsules.test.js` & `test/api.test.js`)**:
   - Akses unauthenticated mengembalikan `401`.
   - Isolasi antar pengguna: User B tidak dapat membaca atau membuka kapsul milik User A (`404`).
   - Penyegelan kapsul dengan durasi kunci di masa depan.
   - Guard server-side: Akses `GET` sebelum waktu buka menyembunyikan `content` (`null`).
   - Guard server-side: Request `POST /unlock` sebelum waktu buka ditolak dengan `403`.
   - Eksekusi unlock setelah waktu tiba: status berubah `unlocked`, `content` dan `reflectionReply` muncul, `+20 XP` dihadiahkan ke companion, dan event milestone terkirim ke lounge.
   - Penghapusan dan pengarsipan kapsul.
2. **Uji Dual-Driver Database**:
   - Skema `time_capsules` tereksekusi tanpa error di SQLite `:memory:` dan siap untuk PostgreSQL.
3. **Smoke Test E2E**:
   - Jalankan server sementara, buat kapsul cepat (durasi pendek), verifikasi masking data melalui `curl`, tunggu hingga waktu tercapai, buka segel, dan pastikan refleksi companion terisi.
