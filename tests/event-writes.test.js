import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';
import { validateEvent } from '../server/events.js';

const baseEvent = {
  title: 'Campus event',
  category: 'Academic',
  description: 'Students share ideas.',
  location: 'Campus Hall',
  organizer_name: 'Demo Society',
  start_at: '2026-12-05T14:00:00.678+08:00',
  end_at: '2026-12-05T16:00:00+08:00',
  join_method: 'external_link',
  join_url: 'https://organizer.example.test/event',
  cover_image_url: 'https://organizer.example.test/cover.jpg',
};

test('event field validation rejects nonexistent dates, timezone loss, and unsafe participation data', () => {
  assert.deepEqual(validateEvent(baseEvent, baseEvent).errors, {});
  for (const [field, value] of [
    ['start_at', '2026-02-29T14:00Z'],
    ['start_at', '2026-04-31T14:00Z'],
    ['start_at', '2026-12-05T14:00'],
    ['start_at', '2026-12-05T24:00Z'],
    ['start_at', '0001-01-01T00:00+08:00'],
    ['end_at', '9999-12-31T23:59-01:00'],
    ['end_at', '2026-12-05T13:59+08:00'],
    ['category', 'Social'],
    ['join_url', 'http://organizer.example.test/'],
    ['join_url', 'https://student:password@organizer.example.test/'],
    ['cover_image_url', 'https://student@organizer.example.test/'],
    ['join_notes', '💬'.repeat(501)],
    ['capacity', 24],
  ]) {
    assert.ok(validateEvent({ ...baseEvent, [field]: value }, { [field]: value }).errors[field], value);
  }
  assert.deepEqual(validateEvent({ ...baseEvent, start_at: '2028-02-29T14:00+0800',
    end_at: '2028-03-01T16:00+08:00' }, baseEvent).errors, {});
  assert.ok(validateEvent({ ...baseEvent, join_method: 'email', join_email: 'not-an-email' }, {}).errors.join_email);
  assert.ok(validateEvent({ ...baseEvent, join_method: 'first_come_first_served', capacity: 1.5 }, {}).errors.capacity);
});

test('event owners can create, list, edit and delete their events while guests and other users cannot write', async (t) => {
  const db = openDatabase(':memory:');
  const origin = 'http://localhost:3000';
  const server = createApp({
    db, auth: { origin, secret: 'test-session-secret-not-used-elsewhere', secure: false },
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    await closed;
    db.close();
  });
  const api = `http://127.0.0.1:${server.address().port}`;

  async function request(path, options = {}) {
    const headers = new Headers({ Origin: origin });
    if (options.cookie) headers.set('Cookie', options.cookie);
    if (options.body !== undefined) headers.set('Content-Type', 'application/json');
    const response = await fetch(api + path, {
      method: options.method ?? 'GET', headers, body: JSON.stringify(options.body),
    });
    const data = response.status === 204 ? null : await response.json();
    return { response, data };
  }

  async function signUp(username) {
    const { response, data } = await request('/api/auth/register', {
      method: 'POST', body: { username, email: `${username}@eventnest.example`, password: 'safe-test-pass' },
    });
    assert.equal(response.status, 201);
    return { cookie: response.headers.get('Set-Cookie').split(';')[0], id: data.user.user_id };
  }

  for (const [page, target] of [
    ['/my-events.html', '/my-events.html'],
    ['/my%2devents.html', '/my-events.html'],
    ['/x/%2e%2e/EVENT-FORM.HTML?id=1', '/event-form.html?id=1'],
    ['/event%2dform.html?id=1', '/event-form.html?id=1'],
  ]) {
    const guest = await fetch(api + page, { redirect: 'manual' });
    assert.equal(guest.status, 302, page);
    const login = new URL(guest.headers.get('Location'), api);
    assert.equal(login.pathname, '/login.html');
    assert.equal(login.searchParams.get('next'), target);
    assert.equal(guest.headers.get('Cache-Control'), 'no-store');
  }
  for (const [path, options] of [
    ['/api/events', { method: 'POST', body: baseEvent }],
    ['/api/events/1', { method: 'PATCH', body: { title: 'No session' } }],
    ['/api/events/1', { method: 'DELETE' }],
    ['/api/my/events', {}],
  ]) {
    assert.equal((await request(path, options)).response.status, 401, path);
  }

  const owner = await signUp('event-owner');
  const other = await signUp('other-student');
  const publish = (body) => request('/api/events', { method: 'POST', cookie: owner.cookie, body });
  assert.equal((await publish({ ...baseEvent, creator_id: other.id })).response.status, 400);
  const created = await publish(baseEvent);
  assert.equal(created.response.status, 201);
  const { event: first } = created.data;
  const id = first.event_id;
  const eventRoute = `/api/events/${id}`;
  assert.equal(first.creator_id, owner.id);
  assert.equal(first.start_at, '2026-12-05T06:00:00.678Z');

  const own = (await request('/api/my/events', { cookie: owner.cookie })).data.events;
  assert.deepEqual(own.map(({ event_id }) => event_id), [id]);
  assert.equal(Object.hasOwn(own[0], 'description'), false);
  assert.deepEqual((await request('/api/my/events', { cookie: other.cookie })).data.events, []);
  assert.equal((await request(eventRoute)).data.event.title, first.title);

  const patch = (body, cookie = owner.cookie, path = eventRoute) => (
    request(path, { method: 'PATCH', body, cookie })
  );
  assert.equal((await patch({ title: 'Forbidden title' }, other.cookie)).response.status, 403);
  assert.equal((await request(eventRoute, { method: 'DELETE', cookie: other.cookie })).response.status, 403);
  assert.equal((await patch({})).response.status, 400);
  assert.equal((await patch({ status: 'Ended' })).response.status, 400);
  assert.equal((await patch({ title: 'Invalid' }, owner.cookie, '/api/events/-1')).response.status, 400);
  assert.equal((await patch({ title: 'Missing' }, owner.cookie, '/api/events/999')).response.status, 404);
  assert.equal((await patch({ start_at: '2026-11-31T08:00Z' })).response.status, 422);
  assert.equal((await request(eventRoute)).data.event.title, first.title);

  const updated = await patch({ title: 'New title', join_method: 'email', join_email: 'owner@example.test' });
  assert.equal(updated.response.status, 200);
  assert.equal(updated.data.event.join_url, null);
  assert.equal(updated.data.event.join_email, 'owner@example.test');
  assert.equal(updated.data.event.start_at, first.start_at);
  assert.equal(updated.data.event.location, first.location);
  assert.equal(updated.data.event.created_at, first.created_at);
  const dropCover = await patch({ join_method: 'first_come_first_served', capacity: 20, cover_image_url: null });
  assert.equal(dropCover.data.event.join_email, null);
  assert.equal(dropCover.data.event.cover_image_url, null);
  assert.equal(dropCover.data.event.capacity, 20);
  assert.equal((await patch({ join_method: 'walk_in' })).data.event.capacity, null);

  db.prepare('INSERT INTO bookmarks (user_id, event_id, note, saved_at) VALUES (?, ?, ?, ?)')
    .run(other.id, id, 'Private note', first.created_at);
  db.prepare(`INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
    VALUES (?, ?, 'Announcement', 'The room is available.', ?, ?)`)
    .run(id, owner.id, first.created_at, first.created_at);
  assert.equal((await request(eventRoute, { method: 'DELETE', cookie: owner.cookie, body: { creator_id: other.id } }))
    .response.status, 400);
  assert.equal((await request(eventRoute, { method: 'DELETE', cookie: owner.cookie })).response.status, 204);
  assert.equal((await request(eventRoute, { method: 'DELETE', cookie: owner.cookie })).response.status, 404);
  assert.deepEqual((await request('/api/my/events', { cookie: owner.cookie })).data.events, []);
  for (const table of ['bookmarks', 'event_updates']) {
    assert.equal(db.prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE event_id = ?`).get(id).n, 0);
  }
});
