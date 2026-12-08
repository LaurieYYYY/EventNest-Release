import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { prepareBookmarkWrites } from '../server/db/bookmarks.js';
import { prepareBookmarkedEvents } from '../server/db/events.js';
import { openDatabase } from '../server/db/index.js';

const origin = 'http://localhost:3000';
const firstSavedAt = '2026-11-16T12:00:00.000Z';
const later = '2026-11-16T13:00:00.000Z';
const fixtureEvent = {
  title: 'Campus event',
  category: 'Academic',
  description: 'Students share ideas.',
  location: 'Campus Hall',
  organizer_name: 'Demo Society',
  start_at: '2026-12-05T14:00:00Z',
  end_at: '2026-12-05T16:00:00Z',
  join_method: 'walk_in',
};

test('SQLite bookmark writes and event summaries isolate notes and retain saved_at', (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const account = db.prepare(`
    INSERT INTO users (username, email, password_hash, created_at, updated_at)
    VALUES (?, ?, 'fixture', ?, ?)
  `);
  const a = account.run('a-reader', 'a@eventnest.example', firstSavedAt, firstSavedAt).lastInsertRowid;
  const b = account.run('b-reader', 'b@eventnest.example', firstSavedAt, firstSavedAt).lastInsertRowid;
  const createEvent = db.prepare(`
    INSERT INTO events (
      creator_id, title, category, description, location, organizer_name, start_at, end_at, join_method,
      created_at, updated_at
    ) VALUES (?, ?, 'Academic', 'Description', 'Campus Hall', 'Organizer', ?, ?, 'walk_in', ?, ?)
  `);
  const eventId = createEvent.run(a, 'Campus event', fixtureEvent.start_at, fixtureEvent.end_at, firstSavedAt, firstSavedAt)
    .lastInsertRowid;
  const writes = prepareBookmarkWrites(db);
  const read = prepareBookmarkedEvents(db);
  assert.deepEqual(writes.create(b, 999, '', firstSavedAt), { missing: true });
  assert.equal(writes.create(b, eventId, 'private B note', firstSavedAt).bookmark.note, 'private B note');
  assert.equal(writes.create(b, eventId, 'duplicate', later).bookmark, undefined);
  assert.equal(writes.remove(a, eventId), false);
  assert.equal(writes.update(a, eventId, 'intrusion'), undefined);
  assert.deepEqual(read(a, later), []);
  assert.equal(writes.update(b, eventId, 'edited note').saved_at, firstSavedAt);
  const [bookmark] = read(b, later);
  assert.equal(bookmark.note, 'edited note');
  assert.equal(bookmark.event.bookmark_count, 1);
  assert.equal(bookmark.event.is_bookmarked, true);
  assert.equal(Object.hasOwn(bookmark.event, 'note'), false);
  assert.equal(Object.hasOwn(bookmark.event, 'description'), false);
  db.prepare('DELETE FROM events WHERE event_id = ?').run(eventId);
  assert.deepEqual(read(b, later), []);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bookmarks').get().n, 0);
});

test('bookmark HTTP routes refuse access to other notes and count only saved items', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  let clock = firstSavedAt;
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

  async function request(path, { method = 'GET', cookie, body } = {}) {
    const headers = { Origin: origin };
    if (cookie) headers.Cookie = cookie;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(base + path, { method, headers, body: JSON.stringify(body) });
    const data = response.status === 204 ? null : await response.json();
    return { response, data };
  }

  async function signUp(username) {
    const { response } = await request('/api/auth/register', {
      method: 'POST', body: { username, email: `${username}@eventnest.example`, password: 'safe-test-pass' },
    });
    assert.equal(response.status, 201);
    return response.headers.get('Set-Cookie').split(';')[0];
  }

  const redirect = await fetch(base + '/bookmarks.html', { redirect: 'manual' });
  assert.equal(redirect.status, 302);
  const login = new URL(redirect.headers.get('Location'), base);
  assert.equal(login.pathname, '/login.html');
  assert.equal(login.searchParams.get('next'), '/bookmarks.html');
  for (const [path, method] of [
    ['/api/bookmarks', 'GET'],
    ['/api/bookmarks/1', 'PATCH'],
    ['/api/events/1/bookmark', 'POST'],
    ['/api/events/1/bookmark', 'DELETE'],
  ]) {
    const { response } = await request(path, { method });
    assert.equal(response.status, 401);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
  }

  const owner = await signUp('event-owner');
  const reader = await signUp('reader');
  const create = async (title) => {
    const { data } = await request('/api/events', { method: 'POST', cookie: owner, body: { ...fixtureEvent, title } });
    return data.event.event_id;
  };
  const first = await create('First event');
  const second = await create('Second event');
  const third = await create('Third event');
  const mutate = (id, method, cookie, body) => (
    request(`/api/events/${id}/bookmark`, { method, cookie, body })
  );
  const edit = (id, cookie, body) => request(`/api/bookmarks/${id}`, { method: 'PATCH', cookie, body });
  const saved = async (cookie) => (await request('/api/bookmarks', { cookie })).data.bookmarks;
  assert.equal((await mutate('abc', 'POST', reader)).response.status, 400);
  assert.equal((await mutate(999, 'POST', reader)).response.status, 404);
  assert.equal((await mutate(first, 'POST', reader, { user_id: 1 })).response.status, 400);
  assert.equal((await mutate(first, 'POST', reader, { note: null })).response.status, 422);
  assert.equal((await mutate(first, 'POST', reader, { note: '📌'.repeat(501) })).response.status, 422);
  assert.equal((await mutate(first, 'POST', reader)).data.bookmark.note, '');
  const secondSave = await Promise.all([
    mutate(second, 'POST', reader, { note: 'second note' }),
    mutate(second, 'POST', reader, { note: 'second note' }),
  ]);
  assert.deepEqual(secondSave.map(({ response }) => response.status).sort(), [201, 409]);

  clock = later;
  assert.equal((await mutate(third, 'POST', reader)).response.status, 201);
  assert.deepEqual((await saved(reader)).map(({ event_id }) => event_id), [third, first, second]);
  assert.deepEqual(await saved(owner), []);
  assert.equal((await edit(first, owner, { note: 'intrusion' })).response.status, 404);
  assert.equal((await mutate(first, 'DELETE', owner)).response.status, 404);
  assert.equal((await edit(first, reader, { user_id: 1, note: '' })).response.status, 400);
  assert.equal((await edit(first, reader, {})).response.status, 422);
  assert.equal((await edit(first, reader, { note: null })).response.status, 422);
  const privateNote = '📌'.repeat(500);
  const edited = await edit(first, reader, { note: privateNote });
  assert.equal(edited.response.status, 200);
  assert.equal(edited.response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(edited.data.bookmark, { event_id: first, note: privateNote, saved_at: firstSavedAt });

  assert.equal((await mutate(first, 'POST', owner, { note: 'Owner’s private note' })).response.status, 201);
  assert.equal((await saved(owner))[0].note, 'Owner’s private note');
  assert.equal((await saved(reader)).find(({ event_id }) => event_id === first).note, privateNote);
  for (const route of ['/api/events', `/api/events/${first}`]) {
    const { data } = await request(route);
    const event = data.event ?? data.events.find(({ event_id }) => event_id === first);
    assert.equal(event.bookmark_count, 2);
    assert.equal(event.is_bookmarked, false);
    assert.equal(Object.hasOwn(event, 'note'), false);
    assert.doesNotMatch(JSON.stringify(event), /private note|📌/i);
  }
  const summary = (await saved(reader)).find(({ event_id }) => event_id === first).event;
  assert.equal(summary.is_bookmarked, true);
  assert.equal(summary.bookmark_count, 2);
  assert.equal(Object.hasOwn(summary, 'note'), false);

  assert.equal((await edit(first, reader, { note: '' })).data.bookmark.note, '');
  assert.equal((await mutate(first, 'DELETE', reader, { user_id: 1 })).response.status, 400);
  assert.equal((await mutate(first, 'DELETE', reader)).response.status, 204);
  assert.equal((await mutate(first, 'DELETE', reader)).response.status, 404);
  assert.equal((await request(`/api/events/${first}`)).data.event.bookmark_count, 1);
  assert.equal((await saved(owner))[0].note, 'Owner’s private note');
  assert.equal((await request(`/api/events/${first}`, { method: 'DELETE', cookie: owner })).response.status, 204);
  assert.deepEqual(await saved(owner), []);
});
