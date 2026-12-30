# Platonik

**Platonik** adalah platform web *full-stack* interaktif yang berevolusi secara modular setiap hari melalui branch harian (`daily/YYYY-MM-DD-<slug>`). Setiap fitur dirancang khusus untuk memanfaatkan kapabilitas server-side yang tidak dapat berjalan di hosting statis seperti GitHub Pages—meliputi autentikasi sesi server, database persisten (PostgreSQL maupun SQLite), sinkronisasi *real-time* (SSE), proxy AI aman di backend, hingga arsitektur siap-deploy ke Google Cloud Run / Neon / Supabase / Railway.

## Struktur Repositori

- `src/` — Backend Node.js 22 ESM (`node:http`, `pg` PostgreSQL + `node:sqlite` dual-driver adapter, `node:crypto`, SSE hub, dan modul fitur di `src/modules/`).
- `public/` — Frontend responsif (HTML5 semantik, Vanilla CSS sistem desain *Warm Japanese Stationery / Café Studio*, dan JavaScript modular).
- `test/` — Pengujian otomatis menggunakan `node:test` (`test/api.test.js` dan `test/database.test.js`).
- `IDEAS.md` — Daftar ide fitur web Platonik yang dikumpulkan setiap hari beserta status pengerjaan.
- `docs/schemas/` — Skema arsitektur, kontrak API, dan rancangan database per fitur.
- `reports/` — Laporan harian hasil pengerjaan dan verifikasi sebelum konfirmasi *push*.

## Menjalankan Secara Lokal

Prasyarat: **Node.js 22+**.

```bash
# Install dependensi (pg driver untuk PostgreSQL produksi)
npm install

# Salin contoh environment variable (opsional)
cp .env.example .env

# Jalankan server lokal (otomatis memakai SQLite ./data/platonik.db jika DATABASE_URL kosong)
npm start

# Mode pengembangan dengan auto-reload
npm run dev

# Jalankan seluruh pengujian otomatis
npm test
```

## Dual-Driver Database Adapter (`src/db/database.js`)

Platonik otomatis memilih mesin database saat startup:
- **PostgreSQL (`pg`)**: Aktif jika `DATABASE_URL` atau `CLOUD_SQL_CONNECTION_NAME` disetel (cocok untuk **Cloud SQL**, **Neon**, **Supabase**, **Railway**, atau **Render Postgres**). Skema tabel dibuat otomatis saat pertama kali berjalan.
- **SQLite (`node:sqlite`)**: Fallback otomatis untuk pengembangan lokal dan testing tanpa konfigurasi (`DB_PATH=./data/platonik.db` atau `:memory:`).

Endpoint `GET /api/health` melaporkan koneksi aktif melalui field `dbDialect` (`"postgres"` atau `"sqlite"`).

## Konfigurasi Environment Variable

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port HTTP server (`8080` di dalam `Dockerfile` Cloud Run) |
| `DATABASE_URL` | *(kosong)* | Connection string PostgreSQL (`postgresql://...`). Jika kosong & tanpa `CLOUD_SQL_CONNECTION_NAME`, fallback ke SQLite |
| `DATABASE_SSL` | *(otomatis)* | `true` untuk memaksa SSL pada Postgres remote (otomatis `false` untuk `localhost` & Unix socket `/cloudsql/...`) |
| `CLOUD_SQL_CONNECTION_NAME` | *(kosong)* | Format `project:region:instance` untuk koneksi Unix socket Cloud SQL di Cloud Run (bersama `PGUSER`, `PGPASSWORD`, `PGDATABASE`) |
| `DB_PATH` | `./data/platonik.db` | Lokasi file SQLite lokal saat `DATABASE_URL` tidak disetel |
| `GEMINI_API_KEY` | *(kosong)* | Opsional. Jika diisi, balasan companion diproxy aman via Gemini API di sisi server |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model Gemini yang dipanggil saat `GEMINI_API_KEY` aktif |

## Panduan Deploy Cepat

### 1. Google Cloud Run + PostgreSQL (Neon / Supabase / Cloud SQL)
```bash
gcloud run deploy platonik \
  --source . \
  --region asia-southeast2 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,DATABASE_URL=postgresql://USER:PASS@HOST/DB?sslmode=require,GEMINI_API_KEY=OPSIONAL"
```
Jika memakai **Cloud SQL Unix Socket**, tambahkan `--add-cloudsql-instances PROJECT:REGION:INSTANCE` dan setel `CLOUD_SQL_CONNECTION_NAME`, `PGUSER`, `PGPASSWORD`, `PGDATABASE`.

### 2. Railway / Render / Fly.io
1. Hubungkan repositori GitHub `piscokz/Platonik` (branch `main`).
2. Tambahkan plugin/layanan **PostgreSQL** lalu pastikan env `DATABASE_URL` terhubung ke service Platonik.
3. Hosting akan otomatis mendeteksi `Dockerfile` (port `8080`) dan menjalankan health check di `GET /api/health`.

## Avatar Studio (Static Web / GitHub Pages)

Direktori `avatar-studio/` berisi aplikasi web **Platonik Avatar Studio** yang berjalan 100% *client-side* (tanpa server backend) menggunakan **`@ikijs/format`**, **`@ikijs/engine`**, **`@ikijs/editor`**, **`ag-psd`**, dan **`@mediapipe/tasks-vision`**.

Fitur utama:
- Live render & kontrol parameter avatar `.iki` berbasis WebGL2 (`Stella` & `Kuro` bawaan berlisensi MIT).
- Validasi rig otomatis (skema `.iki`, tekstur, lipatan mesh, dan stabilitas fisika) serta ekspor `Unduh .iki`.
- `Rig otomatis` langsung di browser dari file `.psd` (RGB 8-bit) atau kumpulan layer `.png`/`.webp` + tombol uji 1-klik **Coba Layer Sampel (5 PNG)**.
- Face tracking webcam real-time dengan **MediaPipe FaceLandmarker** & filter **One-Euro**.
- Penyimpanan karakter lokal di **IndexedDB**, Playground lip-sync mikrofon, dan latar Chroma Key (Green/Blue Screen).

Menjalankan secara lokal:

```bash
cd avatar-studio
npm install
npm run dev      # Server dev Vite
npm test         # Unit test Vitest
npm run build    # Build statis ke avatar-studio/dist
```

Deploy ke GitHub Pages:
Setelah branch ini di-merge ke `main`, buka **Settings → Pages → Build and deployment → Source: GitHub Actions**. Workflow `.github/workflows/deploy-avatar-studio.yml` akan otomatis membangun dan memublikasikan `avatar-studio/dist`. Kode full-stack Node.js di root (`src/`, `public/`, `test/`) tetap utuh dan tidak berubah.
