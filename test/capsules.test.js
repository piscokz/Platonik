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

test('Unauthenticated access to /api/capsules returns 401', async () => {
  const { res, data } = await reqJson('/api/capsules');
  assert.equal(res.status, 401);
  assert.match(data.error, /masuk terlebih dahulu/i);
});

test('Capsule Vault lifecycle: creation validation, server-side redaction, unsealing, reflection, and memory persistence', async () => {
  // 1. Register User 1
  const user1Auth = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'fariyd_capsule', password: 'secretpassword', displayName: 'Fariyd' }
  });
  assert.equal(user1Auth.res.status, 201);
  const cookie1 = extractCookie(user1Auth.res);

  // 2. Reject capsule with past date
  const pastDate = new Date(Date.now() - 1000 * 60).toISOString();
  const pastRes = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookie1,
    body: {
      title: 'Surat Masa Lalu',
      category: 'letter_to_self',
      content: 'Ini tidak boleh lolos',
      unlockAt: pastDate
    }
  });
  assert.equal(pastRes.res.status, 400);
  assert.match(pastRes.data.error, /di masa depan/i);

  // 3. Create a locked capsule (1 hour in the future)
  const futureHour = new Date(Date.now() + 1000 * 3600).toISOString();
  const createHourRes = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookie1,
    body: {
      title: 'Target 1 Jam Kedepan',
      category: 'resolution',
      content: 'Teks rahasia yang tidak boleh bocor ke client!',
      hint: 'Fokus pada arsitektur',
      persona: 'kai',
      unlockAt: futureHour
    }
  });
  assert.equal(createHourRes.res.status, 201);
  assert.equal(createHourRes.data.capsule.isSealed, true);
  assert.equal(createHourRes.data.capsule.content, null); // Strictly redacted!
  assert.match(createHourRes.data.guardianMessage, /Kai/);
  const hourCapsuleId = createHourRes.data.capsule.id;

  // 4. Verify server-side redaction on GET /api/capsules and GET /api/capsules/:id
  const listHour = await reqJson('/api/capsules', { cookie: cookie1 });
  assert.equal(listHour.res.status, 200);
  const foundInList = listHour.data.capsules.find((c) => c.id === hourCapsuleId);
  assert.ok(foundInList);
  assert.equal(foundInList.content, null); // REDACTED on list
  assert.equal(foundInList.isSealed, true);
  assert.equal(foundInList.canUnseal, false);
  assert.ok(foundInList.remainingSec > 3500);

  const detailHour = await reqJson(`/api/capsules/${hourCapsuleId}`, { cookie: cookie1 });
  assert.equal(detailHour.res.status, 200);
  assert.equal(detailHour.data.capsule.content, null); // REDACTED on detail!
  assert.equal(detailHour.data.capsule.canUnseal, false);

  // 5. Attempting to unseal early must return 403 Forbidden
  const earlyUnseal = await reqJson(`/api/capsules/${hourCapsuleId}/unseal`, {
    method: 'POST',
    cookie: cookie1
  });
  assert.equal(earlyUnseal.res.status, 403);
  assert.match(earlyUnseal.data.error, /masih terkunci rapat di server/i);

  // 6. Create a quick capsule for unseal test (1.2 seconds in future)
  const quickFuture = new Date(Date.now() + 1200).toISOString();
  const createQuickRes = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookie1,
    body: {
      title: 'Kapsul Demo Kilat',
      category: 'secret_goal',
      content: 'Pesan rahasia: Berhasil menembus batasan statis dengan backend server-side!',
      hint: 'Petunjuk rahasia demo',
      persona: 'sora',
      unlockAt: quickFuture
    }
  });
  assert.equal(createQuickRes.res.status, 201);
  const quickId = createQuickRes.data.capsule.id;

  // Wait 1.4 seconds so serverNow crosses unlock_at
  await new Promise((resolve) => setTimeout(resolve, 1400));

  // Verify list now says canUnseal: true
  const listAfterWait = await reqJson('/api/capsules', { cookie: cookie1 });
  const quickInList = listAfterWait.data.capsules.find((c) => c.id === quickId);
  assert.ok(quickInList);
  assert.equal(quickInList.canUnseal, true);
  assert.equal(quickInList.remainingSec, 0);

  // Unseal the capsule!
  const unsealRes = await reqJson(`/api/capsules/${quickId}/unseal`, {
    method: 'POST',
    cookie: cookie1
  });
  assert.equal(unsealRes.res.status, 200);
  assert.equal(unsealRes.data.success, true);
  assert.equal(unsealRes.data.capsule.status, 'unsealed');
  assert.equal(
    unsealRes.data.capsule.content,
    'Pesan rahasia: Berhasil menembus batasan statis dengan backend server-side!'
  );
  assert.ok(unsealRes.data.reflections.length >= 1);
  assert.equal(unsealRes.data.reflections[0].authorRole, 'companion');

  // 7. Add user reflection and save to companion memories
  const reflectRes = await reqJson(`/api/capsules/${quickId}/reflections`, {
    method: 'POST',
    cookie: cookie1,
    body: {
      reflectionText: 'Melihat kembali pesan ini, ternyata semua target bisa dieksekusi dengan rapi.',
      saveToMemory: true
    }
  });
  assert.equal(reflectRes.res.status, 201);
  assert.equal(reflectRes.data.success, true);
  assert.ok(reflectRes.data.savedMemory);
  assert.equal(reflectRes.data.savedMemory.category, 'refleksi');
  assert.match(reflectRes.data.savedMemory.fact, /Kapsul Demo Kilat/);

  // Check that memories endpoint has this recorded
  const memList = await reqJson('/api/companion/memories', { cookie: cookie1 });
  assert.equal(memList.res.status, 200);
  const foundMem = memList.data.memories.find((m) => m.category === 'refleksi');
  assert.ok(foundMem);
  assert.match(foundMem.fact, /Kapsul Demo Kilat/);

  // 8. Test cross-user isolation with User 2
  const user2Auth = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'user2_tester', password: 'password123', displayName: 'User Two' }
  });
  const cookie2 = extractCookie(user2Auth.res);

  // User 2 cannot access User 1's capsule
  const user2Get = await reqJson(`/api/capsules/${quickId}`, { cookie: cookie2 });
  assert.equal(user2Get.res.status, 404);

  const user2Unseal = await reqJson(`/api/capsules/${hourCapsuleId}/unseal`, {
    method: 'POST',
    cookie: cookie2
  });
  assert.equal(user2Unseal.res.status, 404);

  const user2Reflect = await reqJson(`/api/capsules/${quickId}/reflections`, {
    method: 'POST',
    cookie: cookie2,
    body: { reflectionText: 'Hacking attempt' }
  });
  assert.equal(user2Reflect.res.status, 404);

  const user2Delete = await reqJson(`/api/capsules/${quickId}`, {
    method: 'DELETE',
    cookie: cookie2
  });
  assert.equal(user2Delete.res.status, 404);

  // 9. User 1 can delete their own capsule
  const user1Delete = await reqJson(`/api/capsules/${quickId}`, {
    method: 'DELETE',
    cookie: cookie1
  });
  assert.equal(user1Delete.res.status, 200);
  assert.equal(user1Delete.data.success, true);

  const checkDeleted = await reqJson(`/api/capsules/${quickId}`, { cookie: cookie1 });
  assert.equal(checkDeleted.res.status, 404);
});
