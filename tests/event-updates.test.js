import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';
import { prepareEventUpdates } from '../server/db/updates.js';
import { validateUpdateText } from '../server/routes/updates.js';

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

test('announcement text trims boundaries and counts Unicode characters without removing line breaks', () => {
  const content = ` ${'📣'.repeat(4998)}\nA `;
  const title = ` ${'📌'.repeat(120)} `;
  const { fields, errors } = validateUpdateText({ title, content }, false);
  assert.deepEqual(errors, {});
  assert.equal(fields.title, title.trim());
  assert.equal(fields.content, content.trim());
  assert.ok(validateUpdateText({ title: '📌'.repeat(121) }, true).errors.title);
  assert.ok(validateUpdateText({ content: '📣'.repeat(5001) }, true).errors.content);
  assert.deepEqual(Object.keys(validateUpdateText({ title: '  ', content: null }, false).errors), ['title', 'content']);
  assert.deepEqual(validateUpdateText({ content: ' Only content. ' }, true).fields, { content: 'Only content.' });
});

test('SQLite announcements authorize the parent creator, preserve prior data, and cascade with the event', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const account = db.prepare(`
    INSERT INTO users (username, email, password_hash, created_at, updated_at)
    VALUES (?, ?, 'fixture', ?, ?)
  `);
  const owner = account.run('owner', 'owner@eventnest.example', firstTime, firstTime).lastInsertRowid;
  const author = account.run('author', 'author@eventnest.example', firstTime, firstTime).lastInsertRowid;
  const eventId = db.prepare(`
    INSERT INTO events (
      creator_id, title, category, description, location, organizer_name, start_at, end_at,
      join_method, created_at, updated_at
    ) VALUES (?, 'Event', 'Academic', 'Details', 'Campus Hall', 'Club', ?, ?, 'walk_in', ?, ?)
  `).run(owner, eventFixture.start_at, eventFixture.end_at, firstTime, firstTime).lastInsertRowid;
  const updates = prepareEventUpdates(db);
  assert.equal(updates.list(999), null);
  assert.deepEqual(updates.list(eventId), []);
  assert.deepEqual(updates.create(eventId, author, { title: 'Unauthorized', content: 'No.' }, firstTime), {
    failure: 'forbidden',
  });
  const importedId = db.prepare(`
    INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
    VALUES (?, ?, 'Imported update', 'Original text', ?, ?)
  `).run(eventId, author, firstTime, firstTime).lastInsertRowid;
  assert.deepEqual(updates.edit(importedId, author, { title: 'Unauthorized' }, secondTime), {
    failure: 'forbidden',
  });
  assert.deepEqual(updates.remove(importedId, author), { failure: 'forbidden' });
  const { update: edited } = updates.edit(importedId, owner, { title: 'Revised title' }, secondTime);
  assert.equal(edited.author_id, author);
  assert.equal(edited.content, 'Original text');
  assert.equal(edited.created_at, firstTime);
  assert.equal(edited.updated_at, secondTime);
  const { update: newer } = updates.create(eventId, owner, { title: 'New update', content: 'New text' }, firstTime);
  assert.deepEqual(updates.list(eventId).map(({ update_id }) => update_id), [newer.update_id, importedId]);
  db.prepare('DELETE FROM events WHERE event_id = ?').run(eventId);
  assert.equal(updates.list(eventId), null);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM event_updates').get().n, 0);
});

test('announcement HTTP routes let guests read and restrict writes to the parent event creator', async (t) => {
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

  async function request(path, options = {}) {
    const headers = {};
    if (options.origin !== null) headers.Origin = options.origin ?? origin;
    if (options.cookie) headers.Cookie = options.cookie;
    if (options.body !== undefined || options.raw !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const response = await fetch(base + path, {
      method: options.method ?? 'GET', headers, body: options.raw ?? JSON.stringify(options.body),
    });
    const data = response.status === 204 ? null : await response.json();
    return { status: response.status, data };
  }

  async function signUp(username) {
    const response = await fetch(base + '/api/auth/register', {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email: `${username}@eventnest.example`, password: 'safe-test-pass' }),
    });
    assert.equal(response.status, 201);
    const { user } = await response.json();
    return { cookie: response.headers.get('Set-Cookie').split(';')[0], id: user.user_id };
  }

  const owner = await signUp('event-owner');
  const other = await signUp('reader');
  const created = await request('/api/events', { method: 'POST', cookie: owner.cookie, body: eventFixture });
  assert.equal(created.status, 201);
  const eventPath = `/api/events/${created.data.event.event_id}`;
  const path = `${eventPath}/updates`;
  const body = { title: '  New update ', content: ' <script>text</script>\nSecond line. ' };
  const publish = (options = {}) => request(path, { method: 'POST', cookie: owner.cookie, body, ...options });
  assert.deepEqual(await request(path), { status: 200, data: { updates: [] } });
  assert.equal((await request('/api/events/999/updates')).status, 404);
  assert.equal((await request('/api/events/abc/updates')).status, 400);
  assert.equal((await publish({ cookie: undefined })).status, 401);
  assert.equal((await publish({ cookie: other.cookie })).status, 403);
  assert.equal((await publish({ origin: 'https://other.example' })).data.error.code, 'INVALID_ORIGIN');
  assert.equal((await publish({ raw: '{' })).status, 400);
  assert.equal((await publish({ body: { ...body, author_id: other.id } })).status, 400);
  assert.equal((await publish({ body: { ...body, title: '  ' } })).status, 422);
  assert.equal((await request('/api/events/999/updates', { method: 'POST', cookie: owner.cookie, body })).status, 404);

  const first = await publish();
  assert.equal(first.status, 201);
  assert.equal(first.data.update.title, 'New update');
  assert.equal(first.data.update.content, '<script>text</script>\nSecond line.');
  assert.equal(first.data.update.author_id, owner.id);
  const id = first.data.update.update_id;
  const rowPath = `/api/updates/${id}`;
  const tied = (await publish({ body: { ...body, title: 'Same time' } })).data.update.update_id;
  clock = secondTime;
  const newer = (await publish({ body: { ...body, title: 'Newer' } })).data.update.update_id;
  const ids = async (cookie) => (await request(path, { cookie })).data.updates.map((update) => update.update_id);
  assert.deepEqual(await ids(), [newer, tied, id]);
  assert.deepEqual(await ids(other.cookie), [newer, tied, id]);

  const patch = (fields, cookie = owner.cookie, target = rowPath) => request(target, { method: 'PATCH', cookie, body: fields });
  assert.equal((await patch({ title: 'Forbidden' }, other.cookie)).status, 403);
  assert.equal((await request(rowPath, { method: 'PATCH', body: { title: 'Guest' } })).status, 401);
  assert.equal((await patch({}, owner.cookie)).status, 400);
  assert.equal((await patch({ event_id: 999 })).status, 400);
  assert.equal((await patch({ content: null })).status, 422);
  assert.equal((await patch({ title: 'Missing' }, owner.cookie, '/api/updates/999')).status, 404);
  assert.equal((await patch({ title: 'Invalid' }, owner.cookie, '/api/updates/0')).status, 400);
  const edited = await patch({ title: 'Edited title' });
  assert.equal(edited.status, 200);
  assert.equal(edited.data.update.content, first.data.update.content);
  assert.equal(edited.data.update.created_at, firstTime);
  assert.equal(edited.data.update.updated_at, secondTime);
  assert.deepEqual(await ids(), [newer, tied, id]);

  const remove = (cookie, body) => request(rowPath, { method: 'DELETE', cookie, body });
  assert.equal((await remove()).status, 401);
  assert.equal((await remove(other.cookie)).status, 403);
  assert.equal((await remove(owner.cookie, { author_id: owner.id })).status, 400);
  assert.equal((await remove(owner.cookie)).status, 204);
  assert.equal((await remove(owner.cookie)).status, 404);
  assert.deepEqual(await ids(), [newer, tied]);
  assert.equal((await request(eventPath, { method: 'DELETE', cookie: owner.cookie })).status, 204);
  assert.equal((await request(path)).status, 404);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM event_updates').get().n, 0);
});
