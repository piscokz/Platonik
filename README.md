# Platonik

**Platonik** adalah platform web *full-stack* interaktif yang berevolusi secara modular setiap hari melalui branch harian (`daily/YYYY-MM-DD-<slug>`). Setiap fitur dirancang khusus untuk memanfaatkan kapabilitas server-side yang tidak dapat berjalan di hosting statis seperti GitHub Pages—meliputi autentikasi sesi server, database persisten, sinkronisasi *real-time* (SSE), proxy AI aman di backend, hingga arsitektur siap-deploy ke Google Cloud Run / Antigravity Apps.

## Struktur Repositori

- `src/` — Backend Node.js 22 ESM (`node:http`, `node:sqlite`, `node:crypto`, SSE hub, dan modul fitur di `src/modules/`).
- `public/` — Frontend responsif (HTML5 semantik, Vanilla CSS sistem desain *Warm Japanese Stationery / Café Studio*, dan JavaScript modular).
- `test/` — Pengujian otomatis menggunakan `node:test`.
- `IDEAS.md` — Daftar ide fitur web Platonik yang dikumpulkan setiap hari beserta status pengerjaan.
- `docs/schemas/` — Skema arsitektur, kontrak API, dan rancangan database per fitur.
- `reports/` — Laporan harian hasil pengerjaan dan verifikasi sebelum konfirmasi *push*.

## Menjalankan Secara Lokal

Prasyarat: **Node.js 22+** (tanpa dependensi eksternal tambahan).

```bash
# Salin contoh environment variable (opsional)
cp .env.example .env

# Jalankan server lokal (default http://localhost:3000)
npm start

# Mode pengembangan dengan auto-reload
npm run dev

# Jalankan seluruh pengujian otomatis
npm test
```

## Konfigurasi Environment Variable

| Variabel | Default | Keterangan |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port HTTP server (`8080` di dalam `Dockerfile` Cloud Run) |
| `DB_PATH` | `./data/platonik.db` | Lokasi file SQLite lokal (atau `:memory:` untuk testing) |
| `GEMINI_API_KEY` | *(kosong)* | Opsional. Jika diisi, balasan companion diproxy aman via Gemini API di sisi server. Jika kosong, fallback otomatis ke persona engine kontekstual lokal. |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model Gemini yang dipanggil saat `GEMINI_API_KEY` aktif |

## Deploy ke Cloud Run / Antigravity Apps

Repositori ini dilengkapi `Dockerfile` berbasis `node:22-alpine` yang menghormati variabel lingkungan `PORT` dan menyediakan endpoint health check di `GET /api/health`.
