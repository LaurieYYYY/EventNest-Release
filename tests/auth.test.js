import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';

const auth = {
  origin: 'http://localhost:3000',
  secret: 'test-session-secret-not-used-elsewhere',
  secure: false,
};

const account = {
  username: 'event-reader',
  email: 'reader@eventnest.example',
  password: ' pass word ',
};

async function listen(t, db, authOptions = auth) {
  const server = createApp({ db, auth: authOptions }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const stop = async () => {
    if (server.listening) {
      const closed = once(server, 'close');
      server.close();
      await closed;
    }
  };
  t.after(stop);
  const base = `http://127.0.0.1:${server.address().port}`;

  return {
    stop,
    async request(path, { method = 'GET', origin = authOptions.origin, body, cookie, proto } = {}) {
      const headers = new Headers();
      if (origin !== null) headers.set('Origin', origin);
      if (cookie) headers.set('Cookie', cookie);
      if (proto) headers.set('X-Forwarded-Proto', proto);
      if (body !== undefined) headers.set('Content-Type', 'application/json');
      const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
      const content = response.status === 204 ? null : await response.json();
      return { response, content };
    },
  };
}

function cookieFrom(response) {
  const cookie = response.headers.get('Set-Cookie');
  assert.ok(cookie);
  return cookie.split(';')[0];
}

test('registration, restart, login rotation, and logout preserve only the active session', async (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'eventnest-auth-'));
  const path = join(directory, 'test.db');
  let db = openDatabase(path);
  t.after(() => {
    db.close();
    rmSync(directory, { recursive: true, force: true });
  });
  let app = await listen(t, db);

  const guest = await app.request('/api/auth/me');
  assert.deepEqual(guest.content, { user: null });
  assert.equal(guest.response.headers.get('Cache-Control'), 'no-store');
  assert.equal(guest.response.headers.get('Set-Cookie'), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 0);

  const registered = await app.request('/api/auth/register', {
    method: 'POST', body: { ...account, email: ' READER@eventnest.example ' },
  });
  assert.equal(registered.response.status, 201);
  assert.equal(registered.content.user.email, account.email);
  assert.equal(Object.hasOwn(registered.content.user, 'password_hash'), false);
  assert.match(registered.response.headers.get('Set-Cookie'), /HttpOnly; SameSite=Lax/);
  const originalCookie = cookieFrom(registered.response);
  const row = db.prepare('SELECT password_hash FROM users').get();
  assert.match(row.password_hash, /^\$2[aby]\$/);
  assert.notEqual(row.password_hash, account.password);

  await app.stop();
  db.close();
  db = openDatabase(path);
  app = await listen(t, db);
  assert.deepEqual((await app.request('/api/auth/me', { cookie: originalCookie })).content, registered.content);

  const wrong = await app.request('/api/auth/login', {
    method: 'POST', cookie: originalCookie, body: { email: account.email, password: account.password.trim() },
  });
  assert.equal(wrong.response.status, 401);
  assert.equal(wrong.content.error.code, 'INVALID_CREDENTIALS');
  assert.deepEqual((await app.request('/api/auth/me', { cookie: originalCookie })).content, registered.content);

  const login = await app.request('/api/auth/login', {
    method: 'POST', cookie: originalCookie, body: { email: account.email, password: account.password },
  });
  assert.equal(login.response.status, 200);
  const currentCookie = cookieFrom(login.response);
  assert.notEqual(currentCookie, originalCookie);
  assert.deepEqual((await app.request('/api/auth/me', { cookie: originalCookie })).content, { user: null });

  const beforeLogout = await app.request('/api/auth/logout', {
    method: 'POST', cookie: currentCookie, origin: 'https://other.example',
  });
  assert.equal(beforeLogout.response.status, 403);
  assert.deepEqual((await app.request('/api/auth/me', { cookie: currentCookie })).content, registered.content);

  const logout = await app.request('/api/auth/logout', { method: 'POST', cookie: currentCookie });
  assert.equal(logout.response.status, 204);
  assert.match(logout.response.headers.get('Set-Cookie'), /^eventnest\.sid=;/);
  assert.deepEqual((await app.request('/api/auth/me', { cookie: currentCookie })).content, { user: null });
  assert.equal((await app.request('/api/auth/logout', { method: 'POST', cookie: currentCookie })).response.status, 401);
});

test('validation, concurrent duplicates, and a failed session write preserve account consistency', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const app = await listen(t, db);
  const register = (body, extra = {}) => app.request('/api/auth/register', { method: 'POST', body, ...extra });

  const originMissing = await register(account, { origin: null });
  assert.equal(originMissing.response.status, 403);
  assert.equal(originMissing.content.error.code, 'INVALID_ORIGIN');
  assert.equal((await register({ ...account, role: 'admin' })).response.status, 400);

  for (const password of ['👋'.repeat(7), '👋'.repeat(19)]) {
    const invalid = await register({ ...account, password });
    assert.equal(invalid.response.status, 422);
    assert.ok(invalid.content.error.fields.password);
  }

  db.exec(`CREATE TEMP TRIGGER fail_session BEFORE INSERT ON sessions
    BEGIN SELECT RAISE(ABORT, 'simulated storage failure'); END;`);
  const failed = await register(account);
  assert.equal(failed.response.status, 500);
  assert.equal(failed.response.headers.get('Set-Cookie'), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 0);
  db.exec('DROP TRIGGER fail_session');

  const first = { ...account, password: '👋'.repeat(18) };
  const second = { ...first, email: first.email.toUpperCase() };
  const outcomes = await Promise.all([register(first), register(second)]);
  assert.deepEqual(outcomes.map(({ response }) => response.status).sort(), [201, 409]);
  const cookie = cookieFrom(outcomes.find(({ response }) => response.status === 201).response);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM users').get().n, 1);
  db.prepare('UPDATE sessions SET expires_at = ?').run(Date.now() - 1);
  assert.deepEqual((await app.request('/api/auth/me', { cookie })).content, { user: null });
});

test('HTTPS proxy issues a secure cookie and public events carry only the active user bookmark status', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const app = await listen(t, db, { ...auth, secure: true, origin: 'https://eventnest.example' });

  const register = (body, proto) => app.request('/api/auth/register', { method: 'POST', body, proto });
  assert.equal((await register(account)).response.status, 403);
  const { response, content } = await register(account, 'https');
  assert.match(response.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Lax/);
  const cookie = cookieFrom(response);
  const other = await register({ ...account, username: 'another-user', email: 'another@eventnest.example' }, 'https');
  const otherCookie = cookieFrom(other.response);

  const starts = '2026-11-15T10:00:00.000Z';
  const ends = '2026-11-15T12:00:00.000Z';
  const event = db.prepare(`
    INSERT INTO events (
      creator_id, title, category, description, location, organizer_name, start_at, end_at, join_method,
      created_at, updated_at
    ) VALUES (?, 'Demo talk', 'Academic', 'A demo.', 'Demo hall', 'Demo club', ?, ?, 'walk_in', ?, ?)
  `).run(content.user.user_id, starts, ends, starts, starts).lastInsertRowid;
  db.prepare('INSERT INTO bookmarks (user_id, event_id, note, saved_at) VALUES (?, ?, ?, ?)')
    .run(content.user.user_id, event, 'Private note', starts);

  for (const path of ['/api/events', `/api/events/${event}`]) {
    for (const [viewer, expected] of [[cookie, true], [otherCookie, false], [undefined, false]]) {
      const { response, content } = await app.request(path, { cookie: viewer, proto: 'https' });
      const result = content.event ?? content.events[0];
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(result.is_bookmarked, expected);
      assert.equal(result.bookmark_count, 1);
      assert.doesNotMatch(JSON.stringify(result), /Private note|password_hash/);
    }
  }

  db.prepare('DELETE FROM users WHERE user_id = ?').run(content.user.user_id);
  assert.deepEqual((await app.request('/api/auth/me', { cookie, proto: 'https' })).content, { user: null });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions').get().n, 1);
});
