import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../server/app.js';
import { prepareEventReads } from '../server/db/events.js';
import { openDatabase } from '../server/db/index.js';

const iso = (hour) => new Date(Date.UTC(2026, 10, 16, hour)).toISOString();
const now = iso(12);

function fixture(t) {
  const db = openDatabase(':memory:');
  t.after(() => db.close());
  const account = db.prepare(`
    INSERT INTO users (username, email, password_hash, created_at, updated_at)
    VALUES (?, ?, 'private-hash', ?, ?)
  `);
  const creator = account.run('organizer', 'organizer@example.test', now, now).lastInsertRowid;
  const visitor = account.run('attendee', 'attendee@example.test', now, now).lastInsertRowid;
  const insert = db.prepare(`
    INSERT INTO events (
      creator_id, title, category, description, location, organizer_name,
      start_at, end_at, join_method, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'walk_in', ?, ?)
  `);
  const read = prepareEventReads(db);
  return {
    db,
    creator,
    insertEvent({ title, category = 'Club', description = 'Event description', location = 'Campus Hall',
      organizer = 'Campus Club', start = 14, end = 15 }) {
      return insert.run(creator, title, category, description, location, organizer, iso(start), iso(end), now, now)
        .lastInsertRowid;
    },
    addBookmark(id) {
      db.prepare('INSERT INTO bookmarks (user_id, event_id, note, saved_at) VALUES (?, ?, ?, ?)')
        .run(visitor, id, 'private note', now);
    },
    list(overrides = {}) {
      return read.list({ q: '', category: null, status: null, page: 1, now, ...overrides });
    },
    detail(id) { return read.detail(id, now); },
  };
}

test('SQLite event reads derive exact boundary statuses and stable public ordering', (t) => {
  const events = fixture(t);
  const first = events.insertEvent({ title: 'Starts now', start: 12, end: 14 });
  const ended = events.insertEvent({ title: 'Ends now', start: 10, end: 12 });
  const older = events.insertEvent({ title: 'Ended earlier', start: 10, end: 11 });
  const upcoming = events.insertEvent({ title: 'Starts later' });
  const tied = events.insertEvent({ title: 'Starts at the same time' });
  events.addBookmark(first);

  const { events: result } = events.list();
  assert.deepEqual(result.map(({ event_id, status }) => [event_id, status]), [
    [first, 'Ongoing'], [upcoming, 'Upcoming'], [tied, 'Upcoming'], [ended, 'Ended'], [older, 'Ended'],
  ]);
  assert.equal(result[0].bookmark_count, 1);
  assert.equal(result[0].is_bookmarked, false);
  assert.equal(result[1].bookmark_count, 0);
  assert.equal('description' in result[0], false);
  const detail = events.detail(first);
  assert.equal(detail.description, 'Event description');
  assert.equal(detail.join_method, 'walk_in');
  assert.equal(detail.bookmark_count, 1);
  assert.equal(detail.is_bookmarked, false);
  for (const field of ['note', 'password_hash', 'email']) {
    assert.equal(field in result[0], false);
    assert.equal(field in detail, false);
  }
  assert.equal(events.detail(9999), undefined);
});

test('SQLite event search matches literal substrings across the four searchable fields', (t) => {
  const events = fixture(t);
  const title = events.insertEvent({ title: 'A 100% title', category: 'Academic' });
  const description = events.insertEvent({ title: 'Workshop', description: 'Find the group_name' });
  const location = events.insertEvent({ title: 'A talk', location: 'North Wing' });
  const organization = events.insertEvent({ title: 'A meeting', organizer: 'BÀND ÉCHO' });
  events.insertEvent({ title: '1000 title', description: 'Find the groupXname', location: 'North Field' });
  for (const [keyword, expected] of [
    ['100%', [title]], ['group_name', [description]], ['NORTH WING', [location]],
    ['bÀnd', [organization]], ['bànd', []], ["%' OR 1=1 --", []],
  ]) {
    assert.deepEqual(events.list({ q: keyword }).events.map(({ event_id }) => event_id), expected);
  }
  assert.equal(events.list({ category: 'Academic', q: 'TITLE', status: 'Upcoming' }).total, 1);
  assert.equal(events.list({ category: 'Academic', q: 'TITLE', status: 'Ended' }).total, 0);
});

test('SQLite event pagination returns twelve rows, stable subsequent pages, and the same total', (t) => {
  const events = fixture(t);
  const ids = Array.from({ length: 15 }, (_, i) => events.insertEvent({ title: `Club event ${i + 1}` }));
  events.insertEvent({ title: 'Other category', category: 'Career' });
  const first = events.list({ category: 'Club' });
  assert.equal(first.page_size, 12);
  assert.equal(first.total, 15);
  assert.deepEqual(first.events.map(({ event_id }) => event_id), ids.slice(0, 12));
  const second = events.list({ category: 'Club', page: 2 });
  assert.equal(second.total, 15);
  assert.deepEqual(second.events.map(({ event_id }) => event_id), ids.slice(12));
  const page = Number.MAX_SAFE_INTEGER;
  assert.deepEqual(events.list({ category: 'Club', page }), { events: [], total: 15, page_size: 12, page });
});

test('public event HTTP routes validate parameters and return SQLite data in the contract shape', async (t) => {
  const events = fixture(t);
  const id = events.insertEvent({ title: 'A 100% campus workshop', category: 'Workshop' });
  events.insertEvent({ title: 'A club event' });
  events.addBookmark(id);
  const server = createApp({ db: events.db, now: () => new Date(now) }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const base = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(`${base}/api/events?q=100%25&category=Workshop&status=Upcoming`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const list = await response.json();
  assert.equal(list.total, 1);
  assert.deepEqual(list.events.map(({ event_id, bookmark_count, is_bookmarked }) =>
    [event_id, bookmark_count, is_bookmarked]), [[id, 1, false]]);
  const details = await fetch(`${base}/api/events/${id}`);
  assert.equal(details.status, 200);
  assert.equal(details.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await details.json(), { event: events.detail(id) });

  for (const [path, status, code] of [
    ['/api/events?q=x&q=y', 400, 'BAD_REQUEST'],
    ['/api/events?category=basketball', 400, 'BAD_REQUEST'],
    ['/api/events?status=soon', 400, 'BAD_REQUEST'],
    ['/api/events?page=0', 400, 'BAD_REQUEST'],
    ['/api/events?page=9007199254740992', 400, 'BAD_REQUEST'],
    [`/api/events?q=${'x'.repeat(101)}`, 400, 'BAD_REQUEST'],
    ['/api/events/abc', 400, 'BAD_REQUEST'],
    ['/api/events/%EE', 400, 'BAD_REQUEST'],
    ['/api/events/999', 404, 'NOT_FOUND'],
    ['/api/unknown', 404, 'NOT_FOUND'],
  ]) {
    const invalid = await fetch(`${base}${path}`);
    assert.equal(invalid.status, status, path);
    assert.equal((await invalid.json()).error.code, code, path);
  }
});
