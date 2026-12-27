# Skema Teknis: Capsule Vault (Time-Locked Reflection & Letter Escrow)

- **Tanggal Dokumen**: `2026-12-27`
- **Fitur**: Capsule Vault (Brankas Kapsul Waktu Terenkripsi Waktu Server)
- **Modul Backend**: `src/modules/capsules/` (`routes.js`, `service.js`)
- **Tabel Database**: `time_capsules` (Didukung di SQLite `node:sqlite` dan PostgreSQL `pg`)
- **Frontend View**: Tab *Kapsul Waktu* (`#view-capsules`) pada antarmuka *Warm Japanese Stationery*

---

## 1. Latar Belakang & Tujuan (Goal)

Setiap akhir tahun atau pergantian fase hidup, orang sering kali ingin menulis surat, resolusi target, atau refleksi pribadi untuk diri mereka di masa depan (misal: "Buka saat 1 Januari 2027", "Buka 6 bulan lagi", atau "Buka setelah lulus").

**Capsule Vault** menyediakan brankas digital di mana pengguna dapat menyegel surat rahasia, janji target, maupun prediksi dengan segel lilin digital (*wax seal*). Pesan ini terkunci secara absolut hingga jam server mencapai waktu pembukaan (`unlock_at`). Ketika waktu tiba, pengguna dapat melakukan ritual pembukaan (*unsealing*), mencatat refleksi perbandingan diri masa lalu vs sekarang, dan menerima pesan reaksi afektif dari *companion* aktif (*Sora / Kai / Hana*) beserta bonus *Bond XP*.

---

## 2. Mengapa Fitur Ini TIDAK BISA Dibuat di GitHub Pages (Static Hosting)

Fitur ini membutuhkan jaminan keamanan kripto-kronologis yang mutlak bergantung pada kapabilitas *server-side*:

1. **Otoritas Waktu Server (Anti Clock-Spoofing)**:
   - Pada situs statis (GitHub Pages / SPA client-only), jam sistem diambil dari perangkat pengguna (`new Date()`). Pengguna dapat dengan mudah memajukan jam komputer atau sistem operasi mereka untuk "membuka" kunci kapsul.
   - Pada Platonik, waktu pembukaan diverifikasi secara ketat oleh server runtime (`Date.now() >= new Date(unlock_at).getTime()`). Klien tidak memiliki kontrol atas jam server.

2. **Pencegahan Kebocoran Data (Server-Side Payload Redaction)**:
   - Pada situs statis, jika data disimpan di `localStorage` atau file JSON publik, isi surat dapat dibuka kapan saja melalui browser DevTools / Storage Inspector.
   - Pada Platonik backend, ketika kapsul masih dalam status terkunci, endpoint API secara tegas **menghapus isi pesan** (`content: null`) sebelum dikirim ke jaringan. Database server menolak mengembalikan kolom teks ke pengguna hingga syarat timestamp server terpenuhi.

3. **Perlindungan Akses Multi-User & Tamper Resistance**:
   - Status pembukaan (`is_unsealed`, `unsealed_at`, `companion_reaction`) disimpan di database relasional persisten yang dilindungi autentikasi sesi `HttpOnly`. Pengguna lain tidak dapat membaca maupun menghapus kapsul milik orang lain.

4. **Integrasi Ekosistem Server (Bond XP, Lounge SSE & AI Companion)**:
   - Saat kapsul dibuka, server secara atomik menambahkan +15 *Bond XP* ke profil *companion*, menghasilkan teks evaluasi cerdas, dan jika disetel publik, memancarkan event perayaan ke *Live Lounge* via Server-Sent Events (SSE).

---

## 3. Diagram Alur & Arsitektur

```mermaid
sequenceDiagram
    autonumber
    actor User as Pengguna (Browser)
    participant API as Platonik API (/api/capsules)
    participant DB as Database (SQLite / Postgres)
    participant Companion as Companion Engine
    participant Lounge as Live Lounge SSE

    User->>API: POST /api/capsules (title, content, unlockAt, sealColor, category)
    Note over API: Validasi waktu unlockAt > now (Server Time)<br/>Sanitasi & Enkapsulasi data
    API->>DB: INSERT INTO time_capsules (...)
    DB-->>API: Row Created (ID: cap_xxx)
    API-->>User: 201 Created (isLocked: true, content: null, timeRemainingSec: T)

    Note over User,API: Saat Kapsul Masih Terkunci (now < unlockAt)
    User->>API: GET /api/capsules/:id
    API->>DB: SELECT * FROM time_capsules WHERE id = :id AND user_id = :userId
    Note over API: Deteksi now < unlockAt -> Redact content: null
    API-->>User: 200 OK (isLocked: true, content: null, timeRemainingSec: T)

    User->>API: POST /api/capsules/:id/unseal (usaha curang sebelum waktunya)
    Note over API: now < unlockAt -> Tolak keras!
    API-->>User: 403 Forbidden ("Kapsul masih terkunci")

    Note over User,API: Saat Waktu Tiba (now >= unlockAt)
    User->>API: POST /api/capsules/:id/unseal { reflection: "..." }
    Note over API: Validasi waktu lolos (now >= unlockAt)
    API->>Companion: Generate reaksi afektif berdasarkan persona aktif
    Companion-->>API: Pesan refleksi companion
    API->>DB: UPDATE time_capsules SET is_unsealed = 1, reflection = ..., companion_reaction = ...
    API->>DB: UPDATE user_companions SET affinity_score = affinity_score + 15
    opt Jika Kapsul Publik / Perayaan
        API->>Lounge: Broadcast event "milestone" via SSE Hub
    end
    API-->>User: 200 OK { capsule (content revealed!), bondXpEarned: 15, companionReaction }
```

---

## 4. Skema Database (Dual-Driver: SQLite & PostgreSQL)

### A. Tabel `time_capsules`
```sql
CREATE TABLE IF NOT EXISTS time_capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'resolusi' CHECK(category IN ('resolusi', 'surat_masa_depan', 'prediksi', 'catatan_rahasia', 'target_karir')),
  seal_color TEXT NOT NULL DEFAULT 'ruby' CHECK(seal_color IN ('ruby', 'amber', 'emerald', 'sapphire', 'indigo', 'obsidian')),
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  unlock_at TEXT NOT NULL,
  is_unsealed INTEGER NOT NULL DEFAULT 0,
  unsealed_at TEXT,
  reflection TEXT,
  companion_reaction TEXT,
  is_public INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_capsules_user ON time_capsules(user_id, unlock_at);
CREATE INDEX IF NOT EXISTS idx_capsules_public ON time_capsules(is_public, unlock_at);
```

### Kolom & Tipe Data:
- `id` (`TEXT PRIMARY KEY`): Format `cap_<hex-random-12>` unik.
- `user_id` (`TEXT NOT NULL`): Foreign key ke `users(id)` berelasi cascading.
- `title` (`TEXT NOT NULL`): Judul kapsul (1..120 karakter).
- `category` (`TEXT NOT NULL`): Kategori segel (`resolusi`, `surat_masa_depan`, `prediksi`, `catatan_rahasia`, `target_karir`).
- `seal_color` (`TEXT NOT NULL`): Warna lilin segel estetika editorial (`ruby`, `amber`, `emerald`, `sapphire`, `indigo`, `obsidian`).
- `content` (`TEXT NOT NULL`): Isi surat / pesan rahasia (1..5000 karakter). Disimpan di server, diredact ketika terkunci.
- `created_at` (`TEXT NOT NULL`): Timestamp ISO-8601 pembuatan.
- `unlock_at` (`TEXT NOT NULL`): Timestamp ISO-8601 batas pembukaan paling awal.
- `is_unsealed` (`INTEGER NOT NULL DEFAULT 0`): `0` = belum dibuka, `1` = telah dibuka.
- `unsealed_at` (`TEXT`): Waktu pertama kali segel dipecahkan.
- `reflection` (`TEXT`): Catatan refleksi pengguna saat membuka kapsul.
- `companion_reaction` (`TEXT`): Respon personal dari companion saat segel dibuka.
- `is_public` (`INTEGER NOT NULL DEFAULT 0`): Apakah ditampilkan di feed inspirasi komunitas.

---

## 5. Kontrak API Endpoints

Semua endpoint beroperasi di bawah prefix `/api/capsules` dan diproteksi autentikasi sesi (Cookie `platonik_session`).

### 1. `GET /api/capsules`
- **Filter Query**: `?status=all|locked|ready|unsealed`
- **Response 200 OK**:
```json
{
  "capsules": [
    {
      "id": "cap_8f7b2a",
      "title": "Resolusi 2027: Luncurkan Studio Indie",
      "category": "resolusi",
      "sealColor": "ruby",
      "isLocked": true,
      "isUnsealed": false,
      "createdAt": "2026-12-27T09:00:00.000Z",
      "unlockAt": "2027-01-01T00:00:00.000Z",
      "timeRemainingSec": 399600,
      "isPublic": false,
      "content": null
    }
  ]
}
```
*Catatan keamanan: Bila `isLocked === true`, kolom `content` wajib bernilai `null`.*

### 2. `POST /api/capsules`
- **Request Body**:
```json
{
  "title": "Catatan untuk Diri Sendiri di Kuartal Baru",
  "category": "surat_masa_depan",
  "sealColor": "emerald",
  "content": "Semoga saat membuka ini, kamu sudah menyelesaikan skema database dan tetap menjaga kesehatan tidurmu.",
  "unlockAt": "2027-01-01T00:00:00.000Z",
  "isPublic": false
}
```
- **Response 201 Created**: Mengembalikan objek kapsul yang disegel (`content` diredact).
- **Error 400 Bad Request**: Judul/konten kosong, atau `unlockAt` di masa lalu.

### 3. `GET /api/capsules/:id`
- **Response 200 OK**: Objek kapsul lengkap (isi `content` hanya dikirim jika `now >= unlockAt` dan telah/dapat dibuka).
- **Response 404 Not Found**: Kapsul tidak ada atau bukan milik pengguna (kecuali publik).

### 4. `POST /api/capsules/:id/unseal`
- **Request Body**:
```json
{
  "reflection": "Melihat catatan ini, ternyata banyak target yang sudah terwujud lebih cepat dari perkiraan!"
}
```
- **Response 200 OK**:
```json
{
  "capsule": {
    "id": "cap_8f7b2a",
    "title": "...",
    "content": "Semoga saat membuka ini...",
    "isLocked": false,
    "isUnsealed": true,
    "unsealedAt": "2027-01-01T00:00:01.000Z",
    "reflection": "Melihat catatan ini...",
    "companionReaction": "Sora tersenyum bangga padamu! Perjalanan waktu membuktikan dedikasimu selama ini."
  },
  "bondXpEarned": 15,
  "newBondScore": 65
}
```
- **Response 403 Forbidden**: Jika waktu server belum mencapai `unlock_at` (`"Kapsul ini masih terkunci hingga ..."`).

### 5. `DELETE /api/capsules/:id`
- **Response 200 OK**: `{ "deleted": true }`
- **Response 404 Not Found**: Tidak ditemukan atau bukan milik pengguna aktif.

### 6. `GET /api/capsules/public`
- **Response 200 OK**: Daftar kapsul komunitas yang sudah terbuka dan ditandai `is_public = 1` untuk etalase inspirasi.

---

## 6. Desain Antarmuka (UI/UX Warm Editorial)

Tab baru **"Kapsul Waktu"** di bar navigasi Platonik:
1. **Header Statistik**: Menampilkan jumlah kapsul tersegel (*Sealed*), kapsul siap dibuka (*Ready to Unseal*), dan kapsul yang sudah dibaca (*Unsealed*).
2. **Formulir Segel Kapsul Baru**:
   - Pilihan segel lilin (*Wax Seal*) warna interaktif (Ruby, Amber, Emerald, Sapphire, Indigo, Obsidian).
   - Input judul dan kategori refleksi.
   - Pilihan durasi cepat (*5 menit untuk demo*, *1 hari*, *Tahun Baru 2027*, *Kustom*).
   - Area penulisan surat editorial dengan watermark segel.
3. **Koleksi Kapsul Digital**:
   - Kartu segel lilin dengan animasi *glowing pulse* untuk kapsul yang sudah siap dibuka.
   - Hitung mundur (*countdown timer*) waktu server dinamis.
   - Modal ritual pembukaan segel (*Unsealing Ceremony*) dengan kartu perbandingan masa lalu dan catatan refleksi saat ini.
   - Pesan balasan khusus dari Sora / Kai / Hana.

---

## 7. Rencana Pengujian & Verifikasi

1. **Unit & Integration Tests (`test/capsules.test.js` & `test/api.test.js`)**:
   - Autentikasi guard `401` saat mengakses `/api/capsules` tanpa sesi.
   - Validasi payload: tolak `unlockAt` di masa lalu (`400`).
   - Verifikasi isolasi time-lock: kapsul masa depan mengembalikan `content: null` dan `isLocked: true`.
   - Percobaan pembukaan awal (`unseal` saat terkunci) wajib mengembalikan `403 Forbidden` dan gagal membuka isi.
   - Pembukaan kapsul yang sudah jatuh tempo (`unlockAt <= now`): berhasil mengembalikan isi asli, mencatat refleksi, menghasilkan companion reaction, dan menambah `+15 Bond XP`.
   - Isolasi antar pengguna: User B tidak bisa melihat atau menghapus kapsul privat User A (`404`).
2. **E2E Smoke Test**:
   - Buat kapsul demo berdurasi 3 detik.
   - Cek `GET`: pastikan `content: null`.
   - Coba unseal langsung: pastikan ditolak `403`.
   - Tunggu 3,5 detik: unseal berhasil `200`, `content` tampil, companion memberikan respon, dan Bond XP bertambah.
