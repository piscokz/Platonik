import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDatabase } from './db/database.js';
import { createLoungeHub } from './lib/sse.js';
import { sendJson, sendError, serveStatic } from './lib/http.js';
import { handleAuthRoutes } from './modules/auth/routes.js';
import { handleCompanionRoutes } from './modules/companion/routes.js';
import { handleFocusRoutes } from './modules/focus/routes.js';
import { handleLoungeRoutes } from './modules/lounge/routes.js';
import { handleCapsulesRoutes } from './modules/capsules/routes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_PUBLIC_DIR = path.resolve(__dirname, '../public');

export async function createApp({
  dbPath = process.env.DB_PATH || './data/platonik.db',
  databaseUrl,
  port = Number(process.env.PORT || 3000),
  publicDir = DEFAULT_PUBLIC_DIR
} = {}) {
  const db = await openDatabase({ dbPath, databaseUrl });
  const hub = createLoungeHub();

  const server = http.createServer(async (req, res) => {
    try {
      const requestUrl = new URL(req.url || '/', 'http://localhost');
      const pathname = requestUrl.pathname;

      if (req.method === 'GET' && pathname === '/api/health') {
        await db.get('SELECT 1 AS ok');
        sendJson(res, 200, {
          status: 'ok',
          dbDialect: db.dialect,
          timestamp: new Date().toISOString(),
          onlineCount: hub.getOnlineCount()
        });
        return;
      }

      if (pathname.startsWith('/api/')) {
        const ctx = { req, res, pathname, url: requestUrl, db, hub };
        if (await handleAuthRoutes(ctx)) return;
        if (await handleCompanionRoutes(ctx)) return;
        if (await handleFocusRoutes(ctx)) return;
        if (await handleLoungeRoutes(ctx)) return;
        if (await handleCapsulesRoutes(ctx)) return;

        sendError(res, 404, 'Endpoint API tidak ditemukan.');
        return;
      }

      if (serveStatic(req, res, publicDir)) {
        return;
      }

      sendError(res, 404, 'Halaman tidak ditemukan.');
    } catch (err) {
      const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
      const message =
        status >= 500 ? 'Terjadi kesalahan pada server.' : err.message || 'Permintaan tidak valid.';
      if (!res.headersSent) {
        sendError(res, status, message);
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  });

  async function start() {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, '0.0.0.0', () => {
        server.off('error', reject);
        resolve();
      });
    });
    const addr = server.address();
    return typeof addr === 'object' && addr ? addr.port : port;
  }

  async function close() {
    hub.closeAll();
    if (typeof server.closeAllConnections === 'function') {
      server.closeAllConnections();
    }
    await new Promise((resolve) => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });
    await db.close();
  }

  return { server, db, hub, start, close };
}
