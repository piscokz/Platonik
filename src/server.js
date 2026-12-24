import { createApp } from './app.js';

const port = Number(process.env.PORT || 3000);
const dbPath = process.env.DB_PATH || './data/platonik.db';

const app = await createApp({
  dbPath,
  databaseUrl: process.env.DATABASE_URL,
  port
});

const listeningPort = await app.start();
console.log(
  `Platonik server listening at http://localhost:${listeningPort} (db: ${app.db.dialect})`
);

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\nReceived ${signal}, shutting down cleanly...`);
  try {
    await app.close();
    process.exit(0);
  } catch (err) {
    console.error('Shutdown error:', err);
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
