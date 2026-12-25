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

test('GET /api/health returns ok status', async () => {
  const { res, data } = await reqJson('/api/health');
  assert.equal(res.status, 200);
  assert.equal(data.status, 'ok');
  assert.equal(data.dbDialect, 'sqlite');
  assert.equal(typeof data.onlineCount, 'number');
});

test('Unauthenticated access to protected endpoints returns 401', async () => {
  const { res } = await reqJson('/api/companion/state');
  assert.equal(res.status, 401);
});

test('Auth lifecycle: register, me, logout, and login', async () => {
  const reg = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'raka_dev', password: 'password123', displayName: 'Raka' }
  });
  assert.equal(reg.res.status, 201);
  assert.equal(reg.data.user.displayName, 'Raka');

  const rawSetCookie = reg.res.headers.get('set-cookie') || '';
  assert.match(rawSetCookie, /platonik_session=/);
  assert.match(rawSetCookie, /HttpOnly/i);
  const cookie = extractCookie(reg.res);

  const me = await reqJson('/api/auth/me', { cookie });
  assert.equal(me.res.status, 200);
  assert.equal(me.data.user.username, 'raka_dev');

  const logout = await reqJson('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(logout.res.status, 200);

  const meAfterLogout = await reqJson('/api/auth/me', { cookie });
  assert.equal(meAfterLogout.data.user, null);

  const login = await reqJson('/api/auth/login', {
    method: 'POST',
    body: { username: 'raka_dev', password: 'password123' }
  });
  assert.equal(login.res.status, 200);
  assert.equal(login.data.user.displayName, 'Raka');
});

test('Guest quick-join creates persistent user and session', async () => {
  const guest = await reqJson('/api/auth/guest', { method: 'POST' });
  assert.equal(guest.res.status, 201);
  assert.equal(guest.data.user.isGuest, true);
  const cookie = extractCookie(guest.res);

  const me = await reqJson('/api/auth/me', { cookie });
  assert.equal(me.data.user.id, guest.data.user.id);
});

test('Companion persona switch, chat persistence, and auto memory extraction', async () => {
  const user = await reqJson('/api/auth/register', {
    method: 'POST',
    body: { username: 'sora_fan', password: 'password123', displayName: 'Dina' }
  });
  const cookie = extractCookie(user.res);

  const switched = await reqJson('/api/companion/persona', {
    method: 'POST',
    cookie,
    body: { persona: 'kai' }
  });
  assert.equal(switched.res.status, 200);
  assert.equal(switched.data.companion.activePersona, 'kai');
  const beforeXp = switched.data.companion.affinityScore;

  const chat = await reqJson('/api/companion/chat', {
    method: 'POST',
    cookie,
    body: { message: 'Nama aku Raka dan aku suka anime slice of life' }
  });
  assert.equal(chat.res.status, 200);
  assert.equal(chat.data.companion.affinityScore, beforeXp + 3);
  assert.ok(chat.data.newMemories.length >= 2, 'Expected name & preference memories extracted');

  const stateRes = await reqJson('/api/companion/state', { cookie });
  assert.equal(stateRes.data.companion.activePersona, 'kai');
  assert.ok(stateRes.data.messages.some((m) => m.content.includes('slice of life')));
  assert.ok(stateRes.data.memories.some((m) => m.fact.includes('Raka')));
  assert.ok(stateRes.data.memories.some((m) => m.fact.toLowerCase().includes('slice of life')));
});

test('Memory manual CRUD and strict cross-user isolation', async () => {
  const u1 = await reqJson('/api/auth/guest', { method: 'POST' });
  const u2 = await reqJson('/api/auth/guest', { method: 'POST' });
  const c1 = extractCookie(u1.res);
  const c2 = extractCookie(u2.res);

  const created = await reqJson('/api/companion/memories', {
    method: 'POST',
    cookie: c1,
    body: { category: 'target', fact: 'Rilis MVP Platonik minggu ini' }
  });
  assert.equal(created.res.status, 201);
  const memId = created.data.memory.id;

  const u2List = await reqJson('/api/companion/memories', { cookie: c2 });
  assert.equal(u2List.data.memories.length, 0);

  const u2Delete = await reqJson(`/api/companion/memories/${memId}`, {
    method: 'DELETE',
    cookie: c2
  });
  assert.equal(u2Delete.res.status, 404);

  const u1Delete = await reqJson(`/api/companion/memories/${memId}`, {
    method: 'DELETE',
    cookie: c1
  });
  assert.equal(u1Delete.res.status, 200);
});

test('Focus session lifecycle: start, 409 conflict, complete awards XP & posts milestone', async () => {
  const u = await reqJson('/api/auth/guest', { method: 'POST' });
  const cookie = extractCookie(u.res);

  const beforeState = await reqJson('/api/companion/state', { cookie });
  const initialXp = beforeState.data.companion.affinityScore;

  const started = await reqJson('/api/focus/start', {
    method: 'POST',
    cookie,
    body: { goal: 'Uji fitur fokus server-side', durationMinutes: 1 }
  });
  assert.equal(started.res.status, 201);
  assert.equal(started.data.session.status, 'active');

  const conflict = await reqJson('/api/focus/start', {
    method: 'POST',
    cookie,
    body: { goal: 'Sesi ganda', durationMinutes: 15 }
  });
  assert.equal(conflict.res.status, 409);

  const focusState = await reqJson('/api/focus/state', { cookie });
  assert.equal(focusState.data.activeSession.id, started.data.session.id);
  assert.ok(focusState.data.activeSession.remainingSec > 0);

  const completed = await reqJson('/api/focus/complete', {
    method: 'POST',
    cookie,
    body: { sessionId: started.data.session.id }
  });
  assert.equal(completed.res.status, 200);
  assert.equal(completed.data.xpAwarded, 12);
  assert.equal(completed.data.companion.affinityScore, initialXp + 12);
  assert.equal(completed.data.loungeEvent.eventType, 'milestone');

  const events = await reqJson('/api/lounge/events');
  assert.ok(events.data.events.some((e) => e.id === completed.data.loungeEvent.id));
});

test('Live Lounge SSE streams presence and real-time cheer broadcast', async () => {
  const u = await reqJson('/api/auth/guest', { method: 'POST' });
  const cookie = extractCookie(u.res);

  const controller = new AbortController();
  const sseRes = await fetch(`${baseUrl}/api/lounge/stream`, {
    signal: controller.signal
  });
  assert.equal(sseRes.status, 200);
  assert.match(sseRes.headers.get('content-type') || '', /text\/event-stream/);

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  async function waitForEvent(expectedText) {
    const deadline = Date.now() + 3000;
    while (!buffer.includes(expectedText) && Date.now() < deadline) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
    }
    assert.ok(
      buffer.includes(expectedText),
      `Expected SSE buffer to include "${expectedText}", got:\n${buffer}`
    );
  }

  await waitForEvent('event: presence');

  const cheer = await reqJson('/api/lounge/cheer', {
    method: 'POST',
    cookie,
    body: { message: 'Semangat semuanya untuk sesi hari ini!' }
  });
  assert.equal(cheer.res.status, 201);

  await waitForEvent('Semangat semuanya untuk sesi hari ini!');

  controller.abort();
  await reader.cancel().catch(() => {});
});

test('Capsule Vault lifecycle: seal, redaction, 403 premature unlock, past unlock, reflection, lounge share, and isolation', async () => {
  const userA = await reqJson('/api/auth/guest', { method: 'POST' });
  const cookieA = extractCookie(userA.res);

  // 1. Unauthenticated check
  const unauth = await reqJson('/api/capsules');
  assert.equal(unauth.res.status, 401);

  // 2. Validation check: rejects invalid category & past unlock time
  const invalidCat = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Target Rahasia',
      content: 'Isi surat rahasia',
      category: 'ngawur',
      durationMinutes: 10
    }
  });
  assert.equal(invalidCat.res.status, 400);

  const pastUnlock = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Target Masa Lalu',
      content: 'Surat terlambat',
      category: 'refleksi',
      unlocksAt: new Date(Date.now() - 60000).toISOString()
    }
  });
  assert.equal(pastUnlock.res.status, 400);

  // 3. Seal a valid capsule (1 hour in future)
  const seal = await reqJson('/api/capsules', {
    method: 'POST',
    cookie: cookieA,
    body: {
      title: 'Menulis Skema Arsitektur Platonik',
      content: 'Pesan rahasia untuk diri sendiri: jangan pernah menyerah!',
      category: 'tujuan',
      moodTag: 'semangat',
      durationMinutes: 60
    }
  });
  assert.equal(seal.res.status, 201);
  const capsuleId = seal.data.capsule.id;
  assert.ok(capsuleId.startsWith('cap_'));
  assert.equal(seal.data.capsule.status, 'sealed');
  assert.equal(seal.data.capsule.isReady, false);
  assert.ok(seal.data.capsule.remainingSec > 3500);
  assert.ok(seal.data.capsule.companionNote.length > 5);

  // 4. GET /api/capsules confirms content is REDACTED (null)
  const list1 = await reqJson('/api/capsules', { cookie: cookieA });
  assert.equal(list1.res.status, 200);
  const foundSealed = list1.data.capsules.find((c) => c.id === capsuleId);
  assert.ok(foundSealed);
  assert.equal(foundSealed.content, null, 'Content MUST be redacted while sealed!');
  assert.equal(foundSealed.isReady, false);

  // 5. Premature unlock returns 403 Forbidden
  const premature = await reqJson(`/api/capsules/${capsuleId}/unlock`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(premature.res.status, 403);
  assert.match(premature.data.error, /masih disegel/);

  // 6. Simulate time passing by updating unlocks_at to 10 seconds ago
  const pastTimestamp = new Date(Date.now() - 10000).toISOString();
  await app.db.run('UPDATE capsules SET unlocks_at = ? WHERE id = ?', [pastTimestamp, capsuleId]);

  // GET /api/capsules now indicates isReady = true, but content is still null until explicitly unlocked
  const list2 = await reqJson('/api/capsules', { cookie: cookieA });
  const foundReady = list2.data.capsules.find((c) => c.id === capsuleId);
  assert.equal(foundReady.isReady, true);
  assert.equal(foundReady.content, null);

  // 7. Legitimate unlock: reveals content and awards +15 Bond XP
  const unlockRes = await reqJson(`/api/capsules/${capsuleId}/unlock`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(unlockRes.res.status, 200);
  assert.equal(unlockRes.data.capsule.status, 'unlocked');
  assert.equal(
    unlockRes.data.capsule.content,
    'Pesan rahasia untuk diri sendiri: jangan pernah menyerah!'
  );
  assert.equal(unlockRes.data.xpAwarded, 15);
  assert.ok(unlockRes.data.celebrationMessage.includes('15 Bond XP'));

  // 8. Add reflection note
  const reflect = await reqJson(`/api/capsules/${capsuleId}/reflect`, {
    method: 'POST',
    cookie: cookieA,
    body: {
      reflectionNote: 'Surat ini berhasil kubaca! Target tercapai dengan sangat baik.'
    }
  });
  assert.equal(reflect.res.status, 200);
  assert.equal(
    reflect.data.capsule.reflectionNote,
    'Surat ini berhasil kubaca! Target tercapai dengan sangat baik.'
  );

  // 9. Share to Live Lounge
  const share = await reqJson(`/api/capsules/${capsuleId}/share-lounge`, {
    method: 'POST',
    cookie: cookieA
  });
  assert.equal(share.res.status, 200);
  assert.equal(share.data.shared, true);

  const loungeEvents = await reqJson('/api/lounge/events');
  assert.ok(
    loungeEvents.data.events.some((e) =>
      e.message.includes('Membuka Kapsul Waktu: "Menulis Skema Arsitektur Platonik"')
    )
  );

  // 10. Strict multi-user isolation: User B cannot delete User A's capsule
  const userB = await reqJson('/api/auth/guest', { method: 'POST' });
  const cookieB = extractCookie(userB.res);

  const crossDel = await reqJson(`/api/capsules/${capsuleId}`, {
    method: 'DELETE',
    cookie: cookieB
  });
  assert.equal(crossDel.res.status, 404);

  // User A deletes own capsule successfully
  const ownDel = await reqJson(`/api/capsules/${capsuleId}`, {
    method: 'DELETE',
    cookie: cookieA
  });
  assert.equal(ownDel.res.status, 200);
  assert.equal(ownDel.data.deleted, true);

  // Capsule no longer in list
  const list3 = await reqJson('/api/capsules', { cookie: cookieA });
  assert.ok(!list3.data.capsules.some((c) => c.id === capsuleId));
});
