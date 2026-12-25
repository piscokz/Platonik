# Skema Arsitektur & Teknis Platonik: Capsule Vault (Time-Locked Reflection & Goal Accountability)

- **Tanggal Rilis Skema**: `2026-12-25` (Asia/Jakarta)
- **Modul**: `src/modules/capsules/`
- **Tujuan**: Memberikan fasilitas kapsul waktu digital ber-segel kriptografis bagi pengguna untuk menulis surat masa depan, komitmen target, atau refleksi pribadi yang dikunci secara otoritatif di sisi server. Surat tidak dapat dibaca oleh siapa pun (bahkan disembunyikan dari payload respons browser) sebelum jam server melewati waktu buka (`unlocks_at`).

---

## 1. Mengapa Fitur Ini TIDAK BISA Berjalan di GitHub Pages

Situs statis (seperti GitHub Pages) memiliki keterbatasan fundamental yang membuat fitur kapsul waktu mustahil diimplementasikan secara aman:
1. **Ketidakberadaan Otoritas Waktu Server (*Server-Enforced Time-Lock*)**:
   - Pada situs statis, validasi tanggal hanya bisa dilakukan di JavaScript browser (`Date.now()`). Pengguna dapat dengan mudah memanipulasi jam sistem pada laptop atau ponsel mereka untuk langsung membuka surat yang seharusnya terkunci.
   - Di Platonik, waktu dievaluasi secara otoritatif oleh runtime server Node.js dan database. Jika `server_time < unlocks_at`, status kapsul tetap terkunci.
2. **Pencegahan Kebocoran Payload (*Content Redaction at Backend*)**:
   - Pada aplikasi statis yang menyimpan data di client-side (seperti LocalStorage atau file JSON publik), teks surat tersimpan di perangkat pengguna atau terkirim utuh lewat network. Pengguna cukup membuka DevTools (Network tab atau Application storage) untuk membaca surat rahasia tersebut sebelum waktunya.
   - Di Platonik, endpoint `GET /api/capsules` melakukan penyaringan (*redaction*) di sisi database/API: kolom `content` diubah menjadi `null` selama kapsul masih berstatus `sealed` dan jam server belum mencapai `unlocks_at`.
3. **Persistensi Relasional Terisolasi & Multi-Pengguna**:
   - Kapsul terhubung secara aman dengan relasi `user_id`, integritas referensial foreign key (`ON DELETE CASCADE`), serta perlindungan hak akses sesi `HttpOnly`.
4. **Integrasi Companion Witness & Live Lounge Broadcast**:
   - Saat kapsul disegel, AI/Virtual Companion yang sedang aktif (*Sora*, *Kai*, *Hana*) menandatangani kapsul dengan *witness blessing*. Saat kapsul berhasil dibuka di masa depan, server memproses kenaikan Bond Affinity XP (+15 XP) dan menyiarkan milestone perayaan ke *Live Focus Lounge* via Server-Sent Events (SSE).

---

## 2. Diagram Alur & Arsitektur Sistem

```mermaid
sequenceDiagram
    autonumber
    actor Pengguna as Pengguna (Browser)
    participant Client as Frontend UI (Capsule Vault)
    participant Server as Server Node.js 22 (App)
    participant Auth as Auth & Sesi (HttpOnly)
    participant DB as Database (SQLite / Postgres)
    participant Companion as Companion Engine
    participant Lounge as SSE Lounge Hub

    Pengguna->>Client: Tulis surat/target, pilih waktu buka & tag mood
    Client->>Server: POST /api/capsules (title, content, category, unlocksAt, moodTag)
    Server->>Auth: Validasi sesi user
    Auth-->>Server: Sesi valid (user_id)
    Server->>Server: Verifikasi unlocksAt > waktu_server_sekarang
    Server->>Companion: Ambil catatan saksi segel (witness note dari persona aktif)
    Server->>DB: INSERT INTO capsules (id, user_id, title, content, unlocks_at, status='sealed', ...)
    Server-->>Client: 201 Created (Kapsul disegel, content dirahasiakan)

    Note over Pengguna,DB: Periode Penguncian (Time-Lock Aktif)
    Pengguna->>Client: Buka tab Kapsul Waktu
    Client->>Server: GET /api/capsules
    Server->>DB: SELECT id, title, category, unlocks_at, status FROM capsules WHERE user_id=?
    Note over Server: Server memfilter payload: content = NULL jika belum waktunya
    Server-->>Client: 200 OK (Daftar kapsul ter-redaksi + countdown server time)

    Note over Pengguna,DB: Waktu Buka Tercapai (server_time >= unlocks_at)
    Pengguna->>Client: Klik "Buka Segel Kapsul"
    Client->>Server: POST /api/capsules/:id/unlock
    Server->>DB: Verifikasi status='sealed' DAN NOW() >= unlocks_at
    Server->>DB: UPDATE capsules SET status='unlocked', unlocked_at=NOW()
    Server->>DB: UPDATE user_companions SET affinity_score = affinity_score + 15
    Server-->>Client: 200 OK (Bongkar surat asli + ucapan perayaan companion + 15 XP)
    Client->>Pengguna: Tampilkan surat lengkap & animasi segel terbuka
    
    opt Bagikan Milestone ke Lounge
        Pengguna->>Client: Klik "Bagikan Momen ke Lounge"
        Client->>Server: POST /api/capsules/:id/share-lounge
        Server->>DB: INSERT INTO lounge_events (milestone pembukaan kapsul)
        Server->>Lounge: Broadcast event via SSE ke seluruh penonton lounge
        Lounge-->>Pengguna: Notifikasi milestone terkirim
    end
```

---

## 3. Skema Database (Dual-Driver: SQLite & PostgreSQL)

### 3.1 SQLite Schema (`SQLITE_SCHEMA_SQL`)

```sql
CREATE TABLE IF NOT EXISTS capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'refleksi' CHECK(category IN ('refleksi', 'tujuan', 'janji', 'rahasia')),
  content TEXT NOT NULL,
  mood_tag TEXT DEFAULT 'tenang',
  companion_persona TEXT NOT NULL DEFAULT 'sora',
  companion_note TEXT,
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unlocked')),
  created_at TEXT NOT NULL,
  unlocks_at TEXT NOT NULL,
  unlocked_at TEXT,
  reflection_note TEXT,
  is_milestone_shared INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_capsules_user_status ON capsules(user_id, status);
CREATE INDEX IF NOT EXISTS idx_capsules_unlocks_at ON capsules(unlocks_at);
```

### 3.2 PostgreSQL Schema (`POSTGRES_SCHEMA_SQL`)

```sql
CREATE TABLE IF NOT EXISTS capsules (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'refleksi' CHECK(category IN ('refleksi', 'tujuan', 'janji', 'rahasia')),
  content TEXT NOT NULL,
  mood_tag TEXT DEFAULT 'tenang',
  companion_persona TEXT NOT NULL DEFAULT 'sora',
  companion_note TEXT,
  status TEXT NOT NULL DEFAULT 'sealed' CHECK(status IN ('sealed', 'unlocked')),
  created_at TEXT NOT NULL,
  unlocks_at TEXT NOT NULL,
  unlocked_at TEXT,
  reflection_note TEXT,
  is_milestone_shared INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_capsules_user_status ON capsules(user_id, status);
CREATE INDEX IF NOT EXISTS idx_capsules_unlocks_at ON capsules(unlocks_at);
```

---

## 4. Spesifikasi Kontrak API (`src/modules/capsules/routes.js`)

Semua endpoint dilindungi oleh sesi autentikasi (`requireAuth`). Jika sesi tidak valid, server mengembalikan `401 Unauthorized`.

### 4.1 `GET /api/capsules`
Mengambil seluruh daftar kapsul waktu milik pengguna yang sedang login.
- **Header**: Cookie `platonik_session`
- **Query Parameter (Opsional)**: `?filter=all|sealed|unlocked`
- **Logika Redaksi Server**:
  - Jika `status === 'sealed'` dan `server_time < unlocks_at`: Kolom `content` dihilangkan atau disetel `null`. Objek menyertakan `isReady: false` dan `remainingSeconds`.
  - Jika `status === 'sealed'` dan `server_time >= unlocks_at`: Objek menyertakan `isReady: true`, `remainingSeconds: 0`. Teks `content` tetap dirahasiakan sampai pengguna secara eksplisit memanggil endpoint `/unlock`.
  - Jika `status === 'unlocked'`: Kolom `content` dikembalikan utuh beserta `reflection_note` dan `unlocked_at`.
- **Contoh Respons (200 OK)**:
  ```json
  {
    "serverTime": "2026-12-25T09:15:00.000Z",
    "capsules": [
      {
        "id": "cap_1735118100_a1b2",
        "title": "Evaluasi Target Akhir Tahun",
        "category": "tujuan",
        "moodTag": "berharap",
        "companionPersona": "sora",
        "companionNote": "Sora mencatat impian ini dengan penuh harapan...",
        "status": "sealed",
        "isReady": false,
        "remainingSeconds": 3600,
        "createdAt": "2026-12-25T08:15:00.000Z",
        "unlocksAt": "2026-12-25T10:15:00.000Z",
        "content": null
      }
    ]
  }
  ```

### 4.2 `POST /api/capsules`
Menyegel kapsul waktu baru.
- **Request Body**:
  ```json
  {
    "title": "Pesan untuk Diri Sendiri Setelah Marathon Koding",
    "content": "Ingat untuk beristirahat, minum air putih, dan bangga dengan proses ini!",
    "category": "refleksi",
    "unlocksAt": "2026-12-25T10:30:00.000Z",
    "moodTag": "semangat"
  }
  ```
- **Validasi**:
  - `title` tidak boleh kosong (maks. 120 karakter).
  - `content` tidak boleh kosong (maks. 5.000 karakter).
  - `unlocksAt` harus berupa ISO string yang sah dan lebih besar dari jam server saat ini (minimal +30 detik di masa depan).
  - `category` salah satu dari: `refleksi`, `tujuan`, `janji`, `rahasia`.
- **Proses Server**:
  - Ambil persona aktif pengguna dari tabel `user_companions`.
  - Buat pesan saksi khusus (*witness seal note*) dari persona tersebut.
  - Simpan kapsul ke tabel `capsules`.
- **Respons (201 Created)**:
  ```json
  {
    "id": "cap_1735118100_a1b2",
    "title": "Pesan untuk Diri Sendiri Setelah Marathon Koding",
    "category": "refleksi",
    "status": "sealed",
    "unlocksAt": "2026-12-25T10:30:00.000Z",
    "companionPersona": "sora",
    "companionNote": "Sora telah mengunci surat ini dengan mantra kedamaian...",
    "message": "Kapsul waktu berhasil disegel di server."
  }
  ```

### 4.3 `POST /api/capsules/:id/unlock`
Membuka segel kapsul waktu yang sudah melewati waktu bukanya.
- **Validasi**:
  - Kapsul harus milik pengguna yang terautentikasi.
  - Kapsul harus berstatus `sealed`.
  - `server_time >= unlocks_at`. Jika jam server belum mencapai waktu buka, server menolak dengan `403 Forbidden` (`"Kapsul ini masih terkunci hingga ..."`).
- **Efek Samping Server**:
  - Update `status = 'unlocked'`, `unlocked_at = NOW()`.
  - Tambahkan Bond XP ke companion aktif (`+15 XP`).
  - Hasilkan ucapan sambutan hangat dari companion pendamping.
- **Respons (200 OK)**:
  ```json
  {
    "id": "cap_1735118100_a1b2",
    "title": "Pesan untuk Diri Sendiri Setelah Marathon Koding",
    "content": "Ingat untuk beristirahat, minum air putih, dan bangga dengan proses ini!",
    "category": "refleksi",
    "status": "unlocked",
    "unlockedAt": "2026-12-25T10:30:05.123Z",
    "companionPersona": "sora",
    "celebrationMessage": "Waktunya telah tiba! Sora senang sekali melihatmu membuka surat ini. +15 Bond XP!",
    "affinityScore": 45,
    "bondLevel": 2
  }
  ```

### 4.4 `POST /api/capsules/:id/reflect`
Menambahkan catatan refleksi masa kini setelah membaca kembali surat masa lalu.
- **Request Body**:
  ```json
  {
    "reflectionNote": "Ternyata target ini tercapai lebih cepat dari yang kubayangkan! Bersyukur sekali."
  }
  ```
- **Validasi**: Kapsul harus berstatus `unlocked`.
- **Respons (200 OK)**: Objek kapsul yang diperbarui.

### 4.5 `POST /api/capsules/:id/share-lounge`
Membagikan milestone pembukaan kapsul ke *Live Focus Lounge* secara publik.
- **Efek Samping**: Menyisipkan event baru bertipe `milestone` ke `lounge_events` dan menyiarkannya lewat SSE Lounge Hub.
- **Respons (200 OK)**:
  ```json
  {
    "shared": true,
    "eventId": 14,
    "message": "Milestone kapsul berhasil dibagikan ke Lounge!"
  }
  ```

### 4.6 `DELETE /api/capsules/:id`
Menghapus kapsul waktu milik pengguna.
- **Validasi**: Isolasi ketat `user_id`. Pengguna lain tidak dapat menghapus kapsul orang lain (`404 Not Found`).
- **Respons (200 OK)**: `{ "deleted": true }`

---

## 5. Integrasi Antarmuka Frontend (`public/`)

1. **Tab Navigasi Baru**:
   - Menambahkan tombol tab `Kapsul Waktu` di navigation bar utama berdampingan dengan `Companion`, `Studio Fokus`, dan `Focus Lounge`.
2. **Header & Aksi**:
   - Judul bernuansa hangat: *"Capsule Vault — Kunci Pesan untuk Dirimu di Masa Depan"*.
   - Tombol aksi utama: `+ Segel Kapsul Baru`.
3. **Formulir Penyegelan (Modal / Drawer)**:
   - Input judul dan kategori (*Refleksi, Target, Janji, Rahasia*).
   - Tombol preset waktu cepat: *1 Menit (Uji Coba)*, *1 Jam*, *1 Hari*, *1 Minggu*, *Akhir Bulan*, serta input tanggal-waktu kustom.
   - Pilihan tag emosi mood saat menulis (*Semangat, Tenang, Cemas, Berharap, Lelah*).
   - Area teks surat dengan penghitung karakter.
   - Kartu pratinjau *Companion Seal Blessing* yang responsif terhadap persona pendamping yang sedang aktif.
4. **Grid Kapsul Interaktif**:
   - Kartu kapsul bergaya *wax seal stamp* dan kertas arsip klasik.
   - Status badge: *Terkunci*, *Siap Dibuka*, *Terbuka*.
   - Timer hitung mundur (*live countdown*) yang disinkronkan dengan jam server.
   - Tombol dinamis:
     - Jika masih terkunci: Ikon gembok dan waktu sisa.
     - Jika sudah siap: Tombol bercahaya keemasan *"Buka Segel Sekarang"*.
     - Jika sudah terbuka: Tombol *"Baca Surat & Tulis Refleksi"*.
5. **Modal Pembongkaran Segel (*Unlock Modal*)**:
   - Animasi segel pecah dan amplop terbuka.
   - Teks surat asli yang terungkap utuh.
   - Balasan perayaan dari companion aktif (+15 XP perayaan).
   - Form input refleksi pasca-buka dan tombol *"Bagikan Momen ke Lounge"*.

---

## 6. Rencana Verifikasi & Pengujian

1. **Unit & API Testing (`test/api.test.js`)**:
   - Akses unauthenticated `GET /api/capsules` harus mengembalikan `401`.
   - Validasi input `POST /api/capsules` (waktu masa lalu harus ditolak `400`).
   - Pembuatan kapsul berstatus `sealed` dan verifikasi bahwa `content` disembunyikan (`null`) pada `GET /api/capsules` saat belum mencapai waktu buka.
   - Pengujian proteksi: pemanggilan `POST /api/capsules/:id/unlock` sebelum waktunya harus ditolak `403`.
   - Pengujian unlock saat waktu buka tercapai: status berubah jadi `unlocked`, teks `content` asli terungkap, dan affinity XP companion bertambah +15.
   - Penambahan catatan refleksi `POST /api/capsules/:id/reflect`.
   - Pembagian milestone ke lounge `POST /api/capsules/:id/share-lounge` menyisipkan event lounge baru.
   - Isolasi multi-pengguna: user B tidak dapat melihat atau menghapus kapsul milik user A.
2. **Database Schema Dual-Driver Testing (`test/database.test.js`)**:
   - Verifikasi skema tabel `capsules` terbuat dengan benar di SQLite in-memory dan PostgreSQL DDL.
3. **Automated Verification (`npm test`)**:
   - Memastikan semua unit test backend lulus tanpa peringatan atau kegagalan.
4. **E2E Smoke Testing (Server Lokal Sementara)**:
   - Menjalankan server sementara pada port acak, menguji endpoint via `curl`, memverifikasi alur segel → redaksi → unlock → refleksi → lounge.
5. **Pembersihan & Git Cleanliness**:
   - Memastikan database uji coba dan file runtime SQLite tidak ter-track oleh git.
