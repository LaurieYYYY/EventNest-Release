import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareSync } from 'bcryptjs';
import { openDatabase } from '../server/db/index.js';

function runScript(script, dbPath) {
  return execFileSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url))], {
    env: { ...process.env, DB_PATH: dbPath },
    encoding: 'utf8',
  });
}

test('SQLite CLI initializes and seeds a file that survives reopening and repeat commands', (t) => {
  const directory = mkdtempSync(join(tmpdir(), 'eventnest-db-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const dbPath = join(directory, 'data', 'eventnest.db');

  runScript('init-db.js', dbPath);
  let db = openDatabase(dbPath);
  try {
    const tables = db.prepare(
      "SELECT name FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    ).all().map(({ name }) => name);
    assert.deepEqual(tables, ['bookmarks', 'event_updates', 'events', 'sessions', 'users']);
    assert.equal(db.prepare('SELECT count(*) AS count FROM users').get().count, 0);
  } finally {
    db.close();
  }

  runScript('seed-demo.js', dbPath);
  db = openDatabase(dbPath);
  try {
    const users = db.prepare('SELECT email, password_hash FROM users ORDER BY email').all();
    assert.deepEqual(users.map(({ email }) => email), ['attendee@eventnest.example', 'organizer@eventnest.example']);
    assert.ok(compareSync('DemoAttendee24!', users[0].password_hash));
    assert.ok(compareSync('DemoOrganizer24!', users[1].password_hash));
    const events = db.prepare('SELECT event_id, join_method, start_at, end_at FROM events').all();
    assert.deepEqual(
      events.map(({ join_method }) => join_method).sort(),
      ['email', 'external_link', 'first_come_first_served', 'walk_in'],
    );
    const now = new Date().toISOString();
    assert.ok(events.some(({ start_at }) => now < start_at));
    assert.ok(events.some(({ start_at, end_at }) => start_at <= now && now < end_at));
    assert.ok(events.some(({ end_at }) => end_at < now));
    db.prepare('UPDATE events SET title = ? WHERE event_id = ?')
      .run('Edited sample event', events[0].event_id);
  } finally {
    db.close();
  }

  runScript('init-db.js', dbPath);
  assert.match(runScript('seed-demo.js', dbPath), /already seeded/);
  db = openDatabase(dbPath);
  try {
    assert.equal(db.prepare('SELECT count(*) AS count FROM events').get().count, 4);
    assert.equal(db.prepare('SELECT count(*) AS count FROM users').get().count, 2);
    assert.ok(db.prepare('SELECT 1 FROM events WHERE title = ?').get('Edited sample event'));
  } finally {
    db.close();
  }
});

test('SQLite enforces foreign keys and bookmark uniqueness and cascades event and account deletes', () => {
  const db = openDatabase(':memory:');
  try {
    const date = '2026-11-15T10:00:00.000Z';
    const end = '2026-11-15T12:00:00.000Z';
    const user = db.prepare(`
      INSERT INTO users (username, email, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const owner = user.run('owner', 'owner@eventnest.example', 'test-only', date, date).lastInsertRowid;
    const attendee = user.run('attendee', 'attendee@eventnest.example', 'test-only', date, date).lastInsertRowid;
    const event = db.prepare(`
      INSERT INTO events (
        creator_id, title, category, description, location, organizer_name, start_at,
        end_at, join_method, created_at, updated_at
      ) VALUES (?, 'Demo talk', 'Academic', 'A demo.', 'Demo hall', 'Demo club', ?, ?, 'walk_in', ?, ?)
    `);
    const bookmark = db.prepare('INSERT INTO bookmarks (user_id, event_id, saved_at) VALUES (?, ?, ?)');
    const update = db.prepare(`
      INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
      VALUES (?, ?, 'Notice', 'Room confirmed.', ?, ?)
    `);

    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys, 1);
    assert.throws(() => event.run(1000, date, end, date, date), /FOREIGN KEY/);

    const firstEvent = event.run(owner, date, end, date, date).lastInsertRowid;
    const secondEvent = event.run(owner, date, end, date, date).lastInsertRowid;
    for (const eventId of [firstEvent, secondEvent]) {
      bookmark.run(attendee, eventId, date);
      update.run(eventId, owner, date, date);
    }
    assert.throws(() => bookmark.run(attendee, firstEvent, date), /UNIQUE constraint/);

    db.prepare('DELETE FROM events WHERE event_id = ?').run(firstEvent);
    assert.equal(db.prepare('SELECT 1 FROM bookmarks WHERE event_id = ?').get(firstEvent), undefined);
    assert.equal(db.prepare('SELECT 1 FROM event_updates WHERE event_id = ?').get(firstEvent), undefined);
    assert.ok(db.prepare('SELECT 1 FROM bookmarks WHERE event_id = ?').get(secondEvent));
    db.prepare('DELETE FROM users WHERE user_id = ?').run(owner);
    assert.equal(db.prepare('SELECT 1 FROM events WHERE event_id = ?').get(secondEvent), undefined);
    assert.equal(db.prepare('SELECT 1 FROM bookmarks WHERE event_id = ?').get(secondEvent), undefined);
    assert.equal(db.prepare('SELECT 1 FROM event_updates WHERE event_id = ?').get(secondEvent), undefined);
    assert.ok(db.prepare('SELECT 1 FROM users WHERE user_id = ?').get(attendee));
  } finally {
    db.close();
  }
});
