import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';
import { prepareProfileWrites, prepareUserAccounts } from '../server/db/users.js';

const origin = 'http://localhost:3000';
const firstTime = '2026-11-16T10:00:00.000Z';
const secondTime = '2026-11-16T11:00:00.000Z';
const eventFixture = {
  title: 'Campus event',
  category: 'Academic',
  description: 'Students share ideas.',
  location: 'Campus Hall',
  organizer_name: 'Demo Society',
  start_at: '2026-12-05T14:00:00Z',
  end_at: '2026-12-05T16:00:00Z',
  join_method: 'walk_in',
};

test('SQLite profile deletion rechecks the verified hash and current session under the write lock', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const account = prepareUserAccounts(db);
  const profile = prepareProfileWrites(db);
  const original = account.create({ username: 'reader', email: 'reader@eventnest.example',
    passwordHash: 'original-hash', timestamp: firstTime });
  const id = original.user_id;
  const session = db.prepare('INSERT INTO sessions (sid, user_id, data, expires_at) VALUES (?, ?, ?, ?)');
  session.run('active-sid', id, '{}', Date.now() + 60_000);
  session.run('expired-sid', id, '{}', Date.now() - 1);
  assert.deepEqual(profile.remove(id, 'expired-sid', 'original-hash'), { status: 'session-expired' });
  db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?').run('changed-hash', id);
  assert.deepEqual(profile.remove(id, 'active-sid', 'original-hash'), { status: 'credentials-changed' });
  assert.equal(profile.passwordById(id), 'changed-hash');
  assert.deepEqual(profile.remove(id, 'active-sid', 'changed-hash'), { status: 'deleted', coverPaths: [] });
  assert.equal(account.profileById(id), undefined);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);
});

test('profile HTTP routes edit only the username and delete just the authenticated account and its dependents', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  let clock = firstTime;
  const server = createApp({
    db,
    now: () => new Date(clock),
    auth: { origin, secret: 'test-session-secret-not-used-elsewhere', secure: false },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    await closed;
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const me = '/api/users/me';

  async function request(path, options = {}) {
    const headers = {};
    if (options.origin !== null) headers.Origin = options.origin ?? origin;
    if (options.cookie) headers.Cookie = options.cookie;
    if (options.body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, {
      method: options.method ?? 'GET', headers, body: JSON.stringify(options.body),
    });
    const data = response.status === 204 ? null : await response.json();
    return { response, data, status: response.status };
  }

  async function signIn(method, body, status) {
    const result = await request(`/api/auth/${method}`, { method: 'POST', body });
    assert.equal(result.status, status);
    return { user: result.data.user, cookie: result.response.headers.get('Set-Cookie').split(';')[0] };
  }

  const redirect = await fetch(base + '/PROFILE%2eHTML', { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  const login = new URL(redirect.headers.get('Location'), base);
  assert.equal(login.pathname, '/login.html');
  assert.equal(login.searchParams.get('next'), '/profile.html');
  for (const method of ['GET', 'PATCH', 'DELETE']) {
    const guest = await request(me, { method });
    assert.equal(guest.status, 401);
    assert.equal(guest.data.error.code, 'AUTH_REQUIRED');
    assert.equal(guest.response.headers.get('Cache-Control'), 'no-store');
  }

  const secret = ' first secret ';
  const email = 'creator@eventnest.example';
  const creator = await signIn('register', { username: 'creator', email, password: secret }, 201);
  const otherSession = await signIn('login', { email, password: secret }, 200);
  const reader = await signIn('register', {
    username: 'reader', email: 'reader@eventnest.example', password: 'second secret',
  }, 201);
  assert.notEqual(creator.cookie, otherSession.cookie);
  const read = async (cookie) => request(me, { cookie });
  const edit = (body) => request(me, { method: 'PATCH', cookie: creator.cookie, body });
  const erase = (body, options = {}) => request(me, { method: 'DELETE', cookie: creator.cookie, body, ...options });

  assert.deepEqual((await read(creator.cookie)).data.user, creator.user);
  assert.deepEqual(Object.keys((await read(creator.cookie)).data.user).sort(),
    ['user_id', 'username', 'email', 'created_at', 'updated_at'].sort());
  assert.equal((await edit({ username: 'reader' })).status, 409);
  assert.equal((await edit({ username: 'A', email: 'new@eventnest.example' })).status, 400);
  assert.equal((await edit({ username: '💡💡' })).status, 422);
  assert.equal((await edit({ username: '💡'.repeat(31) })).status, 422);
  assert.equal((await edit({ user_id: reader.user.user_id, username: 'reader' })).status, 400);
  clock = secondTime;
  const updated = await edit({ username: `  ${'💡'.repeat(30)}  ` });
  assert.equal(updated.status, 200);
  assert.deepEqual(updated.data.user, {
    ...creator.user, username: '💡'.repeat(30), updated_at: secondTime,
  });
  assert.deepEqual((await read(otherSession.cookie)).data.user, updated.data.user);
  assert.deepEqual((await request('/api/auth/me', { cookie: creator.cookie })).data.user, updated.data.user);

  assert.equal((await erase({ password: secret, user_id: reader.user.user_id })).status, 400);
  assert.equal((await erase({})).status, 422);
  assert.equal((await erase({ password: secret }, { origin: 'https://elsewhere.example' })).status, 403);
  const incorrect = await erase({ password: secret.trim() });
  assert.equal(incorrect.status, 401);
  assert.equal(incorrect.data.error.code, 'INVALID_CREDENTIALS');
  assert.equal((await erase({ password: '🔐'.repeat(19) })).data.error.code, 'INVALID_CREDENTIALS');
  assert.equal((await read(creator.cookie)).status, 200);

  async function addEvent(cookie, title) {
    const created = await request('/api/events', { method: 'POST', cookie, body: { ...eventFixture, title } });
    assert.equal(created.status, 201);
    return created.data.event.event_id;
  }
  const owned = await addEvent(creator.cookie, 'Creator event');
  const unrelated = await addEvent(reader.cookie, 'Reader event');
  for (const [id, cookie] of [[owned, creator.cookie], [unrelated, reader.cookie]]) {
    assert.equal((await request(`/api/events/${id}/updates`, { method: 'POST', cookie,
      body: { title: 'Update', content: 'Content' },
    })).status, 201);
  }
  for (const [id, cookie] of [[owned, reader.cookie], [unrelated, creator.cookie], [unrelated, reader.cookie]]) {
    assert.equal((await request(`/api/events/${id}/bookmark`, {
      method: 'POST', cookie, body: { note: 'Private note' },
    })).status, 201);
  }
  db.prepare(`
    INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
    VALUES (?, ?, 'Imported', 'Older announcement', ?, ?)
  `).run(unrelated, creator.user.user_id, firstTime, firstTime);

  const deleted = await erase({ password: secret });
  assert.equal(deleted.status, 204);
  assert.equal(deleted.data, null);
  assert.match(deleted.response.headers.get('Set-Cookie'), /^eventnest\.sid=;/);
  assert.equal(deleted.response.headers.get('Cache-Control'), 'no-store');
  for (const cookie of [creator.cookie, otherSession.cookie]) {
    assert.equal((await read(cookie)).data.error.code, 'AUTH_REQUIRED');
    assert.deepEqual((await request('/api/auth/me', { cookie })).data, { user: null });
  }
  assert.equal((await request('/api/auth/login', {
    method: 'POST', body: { email, password: secret },
  })).data.error.code, 'INVALID_CREDENTIALS');
  assert.deepEqual((await read(reader.cookie)).data.user, reader.user);
  assert.equal((await request(`/api/events/${owned}`)).status, 404);
  assert.equal((await request(`/api/events/${unrelated}`)).data.event.bookmark_count, 1);
  assert.equal((await request(`/api/events/${unrelated}/updates`)).data.updates.length, 1);
  assert.equal((await request('/api/bookmarks', { cookie: reader.cookie })).data.bookmarks.length, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
});
