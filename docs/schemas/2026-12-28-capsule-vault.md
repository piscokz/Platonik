# Skema Teknis — Capsule Vault (Time-Locked Secret Letters & Future Reflection Engine)

- **Tanggal**: 2026-12-28
- **Branch**: `daily/2026-12-28-capsule-vault`
- **Status**: Implementasi Hari ke-2

---

## 1. Tujuan & Alasan Non-GitHub-Pages

Modul **Capsule Vault** adalah brankas waktu editorial untuk platform **Platonik**. Pengguna dapat menulis surat, target rahasia, janji refleksi, atau prediksi untuk diri masa depan yang dititipkan kepada Companion virtual (*Sora*, *Kai*, atau *Hana*) dan disegel di sisi server sampai timestamp yang ditentukan tercapai.

**Mengapa fitur ini MUTLAK membutuhkan server-side dan TIDAK BISA dibuat di GitHub Pages statis?**

1. **Otoritas Waktu Server (Authoritative Server Time)**:
   - Pada situs statis (GitHub Pages), waktu dievaluasi di browser (`new Date()`). Pengguna dapat dengan mudah mengubah jam di sistem operasi mereka untuk mengakali pembukaan kunci waktu.
   - Pada Platonik, verifikasi status segel didasarkan pada jam atomik server backend. Kapsul tidak akan pernah bisa dibuka sebelum waktu server resmi melewati `unlock_at`.

2. **Pencegahan Kebocoran Rahasia (Server-Side Content Redaction)**:
   - Jika diterapkan pada hosting statis, data teks harus disimpan di client (misal di `localStorage` atau file JSON publik). Siapa pun dapat membuka Chrome DevTools, Storage tab, atau Network tab untuk membaca isi surat rahasia sebelum waktunya.
   - Dengan backend Platonik, endpoint `GET /api/capsules` dan `GET /api/capsules/:id` secara aktif melakukan **redaksi muatan data** (`content: null`) jika `unlock_at > serverNow`. Teks surat tidak pernah dikirimkan melalui kabel jaringan (network wire) ke browser hingga waktu segel resmi berakhir.

3. **Verifikasi Transaksi & Audit Log Unsealing**:
   - Proses pembukaan segel (`POST /api/capsules/:id/unseal`) diverifikasi secara transaksional di database server, mencatat timestamp pembukaan `unsealed_at`, dan menghasilkan refleksi companion otomatis.

4. **Integrasi Memori Companion Terpusat**:
   - Hasil refleksi dari kapsul yang dibuka dapat otomatis diarsip ke tabel `memories` milik companion persona di database, memperkaya kepribadian dan memori jangka panjang companion lintas perangkat.

---

## 2. Arsitektur Alur Data & State Machine

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        Browser Client (public/)                        │
│   Top Nav: [Companion & Fokus] [Memori] [Kapsul Waktu] [Live Lounge]   │
│   - Form Pembuatan Kapsul (Pilihan Waktu: 1 Menit, 24 Jam, dst)       │
│   - Daftar Kapsul: Kartu Tersegel (Countdown) vs Kartu Terbuka         │
│   - Dialog Buka Segel & Refleksi Hikmah                                │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │ HTTP JSON (Cookie HttpOnly)
┌───────────────────────────────────▼────────────────────────────────────┐
│                    Node.js 22 Backend (src/app.js)                     │
│  ┌──────────────────────────────────────────────────────────────────┐  │
│  │                    src/modules/capsules/                         │  │
│  │  - POST /api/capsules           -> Validasi unlock_at > now      │  │
│  │  - GET  /api/capsules           -> Redaksi: content=null jika    │  │
│  │                                    unlock_at > now               │  │
│  │  - POST /api/capsules/:id/unseal-> Cek waktu server & buka segel │  │
│  │  - POST /api/capsules/:id/reflec-> Dialog refleksi + simpan      │  │
│  │                                    ke tabel memories             │  │
│  └──────────────────────────────────┬───────────────────────────────┘  │
└─────────────────────────────────────┼──────────────────────────────────┘
                                      ▼
┌────────────────────────────────────────────────────────────────────────┐
│               Database Dual-Driver (PostgreSQL / SQLite)               │
│   - time_capsules (id, user_id, title, category, content,              │
│                    hint, persona, status, unlock_at, unsealed_at)      │
│   - capsule_reflections (id, capsule_id, user_id, author_role,        │
│                          reflection_text, created_at)                  │
│   - memories (otomatis diperkaya saat refleksi disimpan)               │
└────────────────────────────────────────────────────────────────────────┘
```

### State Machine Kapsul:
1. **`sealed`**: `unlock_at > now` (atau belum dibuka user). `content` dirahasiakan oleh backend (`content: null`).
2. **`unsealed`**: `unlock_at <= now` dan pengguna telah mengklik buka segel. `content` dikembalikan utuh, `unsealed_at` tercatat.
3. **`archived`**: Kapsul yang telah selesai direfleksikan dan disimpan dalam arsip kenangan.

---

## 3. Skema Database (`src/db/database.js`)

Tambahan tabel pada `SQLITE_SCHEMA_SQL` dan `POSTGRES_SCHEMA_SQL`:

### Dialek SQLite:
```sql
CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('letter_to_self', 'resolution', 'prediction', 'gratitude', 'secret_goal')),
  content TEXT NOT NULL,
  hint TEXT,
  persona TEXT NOT NULL DEFAULT 'sora',
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unsealed', 'archived')),
  unlock_at TEXT NOT NULL,
  unsealed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS capsule_reflections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  capsule_id TEXT NOT NULL REFERENCES time_capsules(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK(author_role IN ('user', 'companion')),
  reflection_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_time_capsules_user_unlock ON time_capsules(user_id, unlock_at);
CREATE INDEX IF NOT EXISTS idx_capsule_reflections_capsule ON capsule_reflections(capsule_id, id);
```

### Dialek PostgreSQL:
```sql
CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('letter_to_self', 'resolution', 'prediction', 'gratitude', 'secret_goal')),
  content TEXT NOT NULL,
  hint TEXT,
  persona TEXT NOT NULL DEFAULT 'sora',
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unsealed', 'archived')),
  unlock_at TEXT NOT NULL,
  unsealed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS capsule_reflections (
  id BIGSERIAL PRIMARY KEY,
  capsule_id TEXT NOT NULL REFERENCES time_capsules(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role TEXT NOT NULL CHECK(author_role IN ('user', 'companion')),
  reflection_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_time_capsules_user_unlock ON time_capsules(user_id, unlock_at);
CREATE INDEX IF NOT EXISTS idx_capsule_reflections_capsule ON capsule_reflections(capsule_id, id);
```

---

## 4. Kontrak API (`src/modules/capsules/routes.js`)

| Method & Path | Auth | Parameter / Body | Respons Sukses & Redaksi |
| :--- | :--- | :--- | :--- |
| `GET /api/capsules` | Wajib | Query `?status=all\|sealed\|unsealed` | `{ capsules: [ ... ], serverNow }`<br>*(Jika `unlock_at > serverNow`: `content: null`, `is_sealed: true`, `remaining_sec: N`)* |
| `POST /api/capsules` | Wajib | `{ title, category, content, hint, persona, unlockAt }` | `201 Created`<br>`{ capsule, guardianMessage }` |
| `GET /api/capsules/:id` | Wajib | `id` | `{ capsule, reflections, serverNow }`<br>*(Konten hanya tampil jika waktu server terpenuhi atau sudah unsealed)* |
| `POST /api/capsules/:id/unseal` | Wajib | `id` | `200 OK`<br>`{ capsule, companionReflection, success: true }`<br>*(Jika `unlock_at > serverNow` -> `403 Forbidden`)* |
| `POST /api/capsules/:id/reflections` | Wajib | `{ reflectionText, saveToMemory: boolean }` | `201 Created`<br>`{ userReflection, companionReflection, memorySaved }` |
| `DELETE /api/capsules/:id` | Wajib | `id` | `200 OK`<br>`{ success: true }` |

---

## 5. Integrasi Antarmuka Pengguna (UI)

- **Navigasi Utama**:
  - Penambahan menu `Kapsul Waktu` di navigation bar atas Platonik dengan ikon brankas lilin segel (*wax seal*).
- **Tampilan Lemari Kapsul (`#capsule-view`)**:
  - **Banner Inspiratif**: Informasi filosofis mengenai time-locking reflektif dan penjagaan oleh Companion.
  - **Filter Status**: `Semua`, `🔒 Tersegel`, `🔓 Terbuka`.
  - **Grid Kartu Kapsul**:
    - **Kartu Tersegel**: Lencana segel merah marun, indikator countdown dinamis (*live ticking*), petunjuk hint, Companion penjaga, dan tombol `🔒 Masih Terkunci` (berubah menjadi `🔓 Buka Segel Sekarang!` saat waktu tiba).
    - **Kartu Terbuka**: Lencana emas, tanggal penulisan vs tanggal pembukaan, kutipan isi surat, tombol `Lihat & Refleksi`.
- **Modal Pembuatan Kapsul Waktu**:
  - Form ramah dengan preset cepat:
    - `⚡ 1 Menit (Mode Demo Cepat)`
    - `🌙 24 Jam (Hari Esok)`
    - `📅 7 Hari (Pekan Depan)`
    - `🎯 30 Hari (Bulan Depan)`
    - `✨ Tanggal Kustom`
  - Pemilihan Companion penjaga (*Sora*, *Kai*, atau *Hana*) yang memberikan pesan penguncian personal.
- **Dialog Buka Segel & Refleksi**:
  - Animasi pembukaan segel editorial.
  - Pembacaan surat masa lalu dengan visual surat kertas antik.
  - Kotak refleksi untuk merespons diri masa lalu, disertai umpan balik dari Companion penjaga dan opsi `Simpan ke Memori Companion`.

---

## 6. Rencana Pengujian & Verifikasi

1. **Uji Redaksi Server-Side (`test/capsules.test.js`)**:
   - Memastikan request `GET /api/capsules` saat `unlock_at` masih di masa depan mengembalikan `content: null`.
   - Memastikan `POST /api/capsules/:id/unseal` menolak dengan kode `403` jika waktu server belum mencapai `unlock_at`.
2. **Uji Pembukaan Kapsul Setelah Waktu Tiba**:
   - Kapsul dengan `unlock_at` yang telah lewat dapat dibuka, mengembalikan `content` asli secara utuh, dan status berubah menjadi `unsealed`.
3. **Uji Isolasi Multi-Pengguna**:
   - Pengguna A tidak dapat melihat, membuka segel, menambah refleksi, atau menghapus kapsul milik Pengguna B.
4. **Uji Integrasi Memori Companion**:
   - Menambahkan refleksi dengan opsi `saveToMemory: true` berhasil membuat entri di tabel `memories`.
5. **Uji Smoke HTTP Server**:
   - Menjalankan server, membuat pengguna uji, membuat kapsul 1 detik, menunggu 1.5 detik, membuka segel, dan memverifikasi isi respon via cURL.
