import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

let app;
let baseUrl;

before(async () => {
  app = await createApp({ dbPath: ':memory:', port: 0 });
  const port = await app.start();
  baseUrl = `http://127.0.0.1:${port}`;
});

after(async () => {
  await app.close();
});

function extractCookie(res) {
  const setCookie = res.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0];
}

async function reqJson(pathname, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;

  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await res.json();
  return { res, data };
}

test('Capsule Vault unauthenticated access returns 401', async () => {
  const list = await reqJson('/api/capsules');
  assert.equal(list.res.status, 401);

  const seal = await reqJson('/api/capsules/seal', {
    method: 'POST',
    body: { title: 'Rahasia', content: 'Halo masa depan' }
  });
  assert.equal(seal.res.status, 401);
});

test('Capsule Vault validation errors on /api/capsules/seal', async () => {
  const guest = await reqJson('/api/auth/guest', { method: 'POST' });
  const cookie = extractCookie(guest.res);

  const emptyTitle = await reqJson('/api/capsules/seal', {
    method: 'POST',
    cookie,
    body: { title: '', content: 'Isi surat panjang yang sah' }
  });
  assert.equal(emptyTitle.res.status, 400);

  const emptyContent = await reqJson('/api/capsules/seal', {
    method: 'POST',
    cookie,
    body: { title: 'Judul Sah', content: 'hi' }
  });
  assert.equal(emptyContent.res.status, 400);
});

test('Capsule Vault lifecycle: sealing, server time-lock masking, 403 guard, unlock & XP reward, archive, and delete', async () => {
  // 1. Register User A
  const regA = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'alya_dev', password: 'password123', displayName: 'Alya' }
  });
  assert.equal(regA.res.status, 201);
  const cookieA = extractCookie(regA.res);

  // Add a personal memory so reflection can weave it in
  await reqJson('/api/companion/memories', {
    method: 'POST',
    cookie: cookieA,
    body: { fact: 'Suka membaca buku di kafe akhir pekan', category: 'hobi' }
  });

  // 2. Seal a new capsule with 24 hours lock
  const secretText = 'Surat rahasia untuk Alya di masa depan: Jangan pernah menyerah!';
  const seal = await reqJson('/api/capsules/seal', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Target Belajar Sistem Terdistribusi',
      content: secretText,
      persona: 'sora',
      sealStyle: 'sakura',
      unlockInSec: 86400
    }
  });
  assert.equal(seal.res.status, 201);
  const capsule = seal.data.capsule;
  assert.equal(capsule.title, 'Target Belajar Sistem Terdistribusi');
  assert.equal(capsule.sealStyle, 'sakura');
  assert.equal(capsule.isLocked, true);
  assert.equal(capsule.canUnlock, false);
  // Content MUST be masked!
  assert.equal(capsule.content, null);
  assert.ok(capsule.remainingSec > 80000);

  // 3. Verify GET /api/capsules masks content while locked
  const list = await reqJson('/api/capsules', { cookie: cookieA });
  assert.equal(list.res.status, 200);
  assert.equal(list.data.capsules.length, 1);
  assert.equal(list.data.capsules[0].id, capsule.id);
  assert.equal(list.data.capsules[0].content, null);
  assert.equal(list.data.capsules[0].reflectionReply, null);
  assert.equal(list.data.capsules[0].isLocked, true);

  // 4. Verify GET /api/capsules/:id masks content
  const single = await reqJson(`/api/capsules/${capsule.id}`, { cookie: cookieA });
  assert.equal(single.res.status, 200);
  assert.equal(single.data.capsule.content, null);
  assert.equal(single.data.capsule.isLocked, true);

  // 5. Verify server-authoritative 403 Forbidden when unlocking prematurely
  const earlyUnlock = await reqJson(`/api/capsules/${capsule.id}/unlock`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(earlyUnlock.res.status, 403);
  assert.match(earlyUnlock.data.error, /Jam server tidak dapat dimanipulasi/);

  // 6. Cross-user isolation: User B cannot access or unlock User A's capsule
  const regB = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'budi_ops', password: 'password123', displayName: 'Budi' }
  });
  const cookieB = extractCookie(regB.res);

  const foreignGet = await reqJson(`/api/capsules/${capsule.id}`, { cookie: cookieB });
  assert.equal(foreignGet.res.status, 404);

  const foreignUnlock = await reqJson(`/api/capsules/${capsule.id}/unlock`, {
    method: 'POST',
    cookie: cookieB
  });
  assert.equal(foreignUnlock.res.status, 404);

  // 7. Test Archive on sealed capsule should fail
  const earlyArchive = await reqJson(`/api/capsules/${capsule.id}/archive`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(earlyArchive.res.status, 400);

  // 8. Fast-forward unlock time in DB to simulate reaching unlocks_at
  const pastTime = new Date(Date.now() - 5000).toISOString();
  await app.db.run(
    `UPDATE time_capsules SET unlocks_at = ? WHERE id = ?`,
    [pastTime, capsule.id]
  );

  // Check that canUnlock is now true
  const readyList = await reqJson('/api/capsules', { cookie: cookieA });
  assert.equal(readyList.data.capsules[0].canUnlock, true);
  assert.equal(readyList.data.capsules[0].remainingSec, 0);

  // 9. Execute unlock officially
  const unlockRes = await reqJson(`/api/capsules/${capsule.id}/unlock`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(unlockRes.res.status, 200);
  assert.equal(unlockRes.data.awardedXp, 20);
  assert.ok(unlockRes.data.capsule.content === secretText, 'Content should now be revealed!');
  assert.equal(unlockRes.data.capsule.status, 'unlocked');
  assert.equal(unlockRes.data.capsule.isLocked, false);
  assert.ok(typeof unlockRes.data.capsule.reflectionReply === 'string');
  assert.ok(unlockRes.data.capsule.reflectionReply.length > 20);
  assert.match(unlockRes.data.capsule.reflectionReply, /Alya/);

  // Verify companion affinity XP increased (+20)
  assert.ok(unlockRes.data.companion.affinityScore >= 30);

  // Verify milestone was posted in lounge_events
  const loungeEvents = await app.db.all(
    `SELECT event_type, message FROM lounge_events WHERE author_name = 'Alya' ORDER BY id DESC`
  );
  assert.ok(loungeEvents.some((ev) => ev.message.includes('Membuka Kapsul Waktu')));

  // 10. Archive capsule
  const archiveRes = await reqJson(`/api/capsules/${capsule.id}/archive`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(archiveRes.res.status, 200);
  assert.equal(archiveRes.data.capsule.status, 'archived');

  // 11. Delete capsule
  const delRes = await reqJson(`/api/capsules/${capsule.id}`, {
    method: 'DELETE',
    cookie: cookieA
  });
  assert.equal(delRes.res.status, 200);

  // Confirm deleted
  const getAfterDel = await reqJson(`/api/capsules/${capsule.id}`, { cookie: cookieA });
  assert.equal(getAfterDel.res.status, 404);
});
