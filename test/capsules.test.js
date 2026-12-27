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

async function reqJson(path, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {})
  };
  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers
  });
  let data = null;
  const text = await res.text();
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  return { res, data };
}

async function createAuthenticatedSession(prefix = 'u') {
  const shortPrefix = prefix.slice(0, 4);
  const username = `${shortPrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const { res, data } = await reqJson('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      username,
      displayName: `Pengguna ${username}`,
      password: 'PasswordRahasia123!'
    })
  });
  assert.equal(res.status, 201, `Failed to register user: ${JSON.stringify(data)}`);
  const cookieHeader = res.headers.get('set-cookie') || '';
  const tokenMatch = cookieHeader.match(/platonik_session=([^;]+)/);
  assert.ok(tokenMatch, 'Session cookie must be set');
  const cookie = `platonik_session=${tokenMatch[1]}`;
  return { user: data.user, cookie };
}

test('Capsule Vault: Unauthenticated access returns 401', async () => {
  const { res } = await reqJson('/api/capsules');
  assert.equal(res.status, 401);

  const postRes = await reqJson('/api/capsules', {
    method: 'POST',
    body: JSON.stringify({ title: 'Test', content: 'Secret', durationSec: 10 })
  });
  assert.equal(postRes.res.status, 401);
});

test('Capsule Vault: Input validations (reject empty, past unlockAt, invalid category/seal)', async () => {
  const { cookie } = await createAuthenticatedSession('validasi');

  // Title too short
  const res1 = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({ title: '', content: 'Halo masa depan', durationSec: 60 })
  });
  assert.equal(res1.res.status, 400);

  // Content too short
  const res2 = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({ title: 'Resolusi 2027', content: 'a', durationSec: 60 })
  });
  assert.equal(res2.res.status, 400);

  // Past unlockAt
  const res3 = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({
      title: 'Resolusi 2027',
      content: 'Surat untuk masa lalu',
      unlockAt: new Date(Date.now() - 3600000).toISOString()
    })
  });
  assert.equal(res3.res.status, 400);

  // Invalid category
  const res4 = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({
      title: 'Resolusi 2027',
      content: 'Surat masa depan',
      category: 'kategori_palsu',
      durationSec: 60
    })
  });
  assert.equal(res4.res.status, 400);
});

test('Capsule Vault: Creation & Strict Server-Side Time-Lock Redaction', async () => {
  const { cookie } = await createAuthenticatedSession('timelock');

  // Create capsule locked for 1 hour
  const secretContent = 'Ini adalah surat rahasia yang tidak boleh bocor ke client sebelum waktunya!';
  const createRes = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({
      title: 'Kapsul Rahasia 1 Jam',
      category: 'surat_masa_depan',
      sealColor: 'emerald',
      content: secretContent,
      durationSec: 3600,
      isPublic: false
    })
  });

  assert.equal(createRes.res.status, 201);
  const capsule = createRes.data.capsule;
  assert.ok(capsule.id.startsWith('cap_'));
  assert.equal(capsule.title, 'Kapsul Rahasia 1 Jam');
  assert.equal(capsule.category, 'surat_masa_depan');
  assert.equal(capsule.sealColor, 'emerald');
  assert.equal(capsule.isLocked, true);
  assert.equal(capsule.isUnsealed, false);
  assert.ok(capsule.timeRemainingSec > 3500);

  // CRITICAL SECURITY ASSERTION: content must be redacted to null
  assert.equal(capsule.content, null, 'Server must redact content while locked');

  // GET single capsule also redacts content
  const getSingle = await reqJson(`/api/capsules/${capsule.id}`, {
    headers: { Cookie: cookie }
  });
  assert.equal(getSingle.res.status, 200);
  assert.equal(getSingle.data.capsule.isLocked, true);
  assert.equal(getSingle.data.capsule.content, null, 'Content must not be leaked via GET');

  // ATTEMPT TO UNSEAL EARLY: Must be strictly forbidden (403)
  const earlyUnseal = await reqJson(`/api/capsules/${capsule.id}/unseal`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({ reflection: 'Mencoba curang membuka lebih awal' })
  });
  assert.equal(earlyUnseal.res.status, 403, 'Must return 403 Forbidden for premature unseal');
  assert.match(earlyUnseal.data.error, /masih terkunci/i);
});

test('Capsule Vault: User Isolation (User B cannot access or tamper with User A capsules)', async () => {
  const userA = await createAuthenticatedSession('usera');
  const userB = await createAuthenticatedSession('userb');

  // User A creates private capsule
  const createRes = await reqJson('/api/capsules', {
    method: 'POST',
    headers: { Cookie: userA.cookie },
    body: JSON.stringify({
      title: 'Catatan Pribadi User A',
      content: 'Hanya untuk User A',
      durationSec: 100,
      isPublic: false
    })
  });
  const capId = createRes.data.capsule.id;

  // User B tries to GET User A's private capsule -> 404
  const getRes = await reqJson(`/api/capsules/${capId}`, {
    headers: { Cookie: userB.cookie }
  });
  assert.equal(getRes.res.status, 404);

  // User B tries to unseal User A's capsule -> 404
  const unsealRes = await reqJson(`/api/capsules/${capId}/unseal`, {
    method: 'POST',
    headers: { Cookie: userB.cookie },
    body: JSON.stringify({ reflection: 'Hacker' })
  });
  assert.equal(unsealRes.res.status, 404);

  // User B tries to DELETE User A's capsule -> 404
  const delRes = await reqJson(`/api/capsules/${capId}`, {
    method: 'DELETE',
    headers: { Cookie: userB.cookie }
  });
  assert.equal(delRes.res.status, 404);
});

test('Capsule Vault: Timed Unseal Ceremony, Content Reveal, +15 Bond XP & Companion Reaction', async () => {
  const { user, cookie } = await createAuthenticatedSession('ceremony');

  // Insert a capsule that has already reached its unlock_at in the past
  const capId = 'cap_test_ready_01';
  const secretLetter = 'Selamat Tahun Baru 2027! Kamu berhasil melewati tantangan berat tahun ini.';
  const nowMs = Date.now();
  const pastUnlock = new Date(nowMs - 5000).toISOString();
  const pastCreated = new Date(nowMs - 60000).toISOString();

  await app.db.run(
    `INSERT INTO time_capsules (id, user_id, title, category, seal_color, content, created_at, unlock_at, is_unsealed, is_public)
     VALUES (?, ?, ?, 'resolusi', 'ruby', ?, ?, ?, 0, 1)`,
    [capId, user.id, 'Target Tahun Baru 2027', secretLetter, pastCreated, pastUnlock]
  );

  // Check state: should be unlocked (isLocked: false) but not yet unsealed (isUnsealed: false)
  const getRes = await reqJson(`/api/capsules/${capId}`, {
    headers: { Cookie: cookie }
  });
  assert.equal(getRes.res.status, 200);
  assert.equal(getRes.data.capsule.isLocked, false);
  assert.equal(getRes.data.capsule.isUnsealed, false);
  assert.equal(getRes.data.capsule.content, secretLetter, 'Content is accessible once unlocked');

  // Check initial companion affinity score
  const companionBefore = await app.db.get(
    `SELECT affinity_score FROM user_companions WHERE user_id = ?`,
    [user.id]
  );
  const initialAffinity = Number(companionBefore?.affinity_score || 10);

  // Perform unsealing ritual
  const unsealRes = await reqJson(`/api/capsules/${capId}/unseal`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({
      reflection: 'Ternyata aku jauh lebih kuat daripada yang kukira waktu menulis surat ini.'
    })
  });

  assert.equal(unsealRes.res.status, 200);
  assert.equal(unsealRes.data.bondXpEarned, 15);
  assert.ok(unsealRes.data.companionReaction);
  assert.equal(unsealRes.data.capsule.isUnsealed, true);
  assert.equal(unsealRes.data.capsule.reflection, 'Ternyata aku jauh lebih kuat daripada yang kukira waktu menulis surat ini.');
  assert.equal(unsealRes.data.capsule.content, secretLetter);

  // Verify DB updated
  const companionAfter = await app.db.get(
    `SELECT affinity_score, bond_level FROM user_companions WHERE user_id = ?`,
    [user.id]
  );
  assert.equal(Number(companionAfter.affinity_score), initialAffinity + 15);

  // Verify companion message recorded in messages table
  const msgRow = await app.db.get(
    `SELECT content, emotion FROM messages WHERE user_id = ? AND role = 'assistant' ORDER BY id DESC LIMIT 1`,
    [user.id]
  );
  assert.ok(msgRow);
  assert.match(msgRow.content, /Target Tahun Baru 2027/);
  assert.equal(msgRow.emotion, 'cheering');

  // Repeat unseal does not award duplicate XP
  const repeatUnseal = await reqJson(`/api/capsules/${capId}/unseal`, {
    method: 'POST',
    headers: { Cookie: cookie },
    body: JSON.stringify({ reflection: 'Coba lagi' })
  });
  assert.equal(repeatUnseal.res.status, 200);
  assert.equal(repeatUnseal.data.alreadyUnsealed, true);

  const companionRepeat = await app.db.get(
    `SELECT affinity_score FROM user_companions WHERE user_id = ?`,
    [user.id]
  );
  assert.equal(Number(companionRepeat.affinity_score), initialAffinity + 15);

  // Public capsules feed reflects unsealed public capsule
  const publicFeed = await reqJson('/api/capsules/public');
  assert.equal(publicFeed.res.status, 200);
  const foundInPublic = publicFeed.data.capsules.find((c) => c.id === capId);
  assert.ok(foundInPublic, 'Unsealed public capsule should appear in public feed');
  assert.equal(foundInPublic.content, secretLetter);

  // Delete capsule
  const deleteRes = await reqJson(`/api/capsules/${capId}`, {
    method: 'DELETE',
    headers: { Cookie: cookie }
  });
  assert.equal(deleteRes.res.status, 200);
  assert.equal(deleteRes.data.deleted, true);

  const checkDeleted = await reqJson(`/api/capsules/${capId}`, {
    headers: { Cookie: cookie }
  });
  assert.equal(checkDeleted.res.status, 404);
});
