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
