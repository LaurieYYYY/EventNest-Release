import { hash } from 'bcryptjs';
import { databasePath } from '../server/config.js';
import { openDatabase, withWriteTransaction } from '../server/db/index.js';

const accounts = [
  { username: 'demo-organizer', email: 'organizer@eventnest.example', password: 'DemoOrganizer24!' },
  { username: 'demo-attendee', email: 'attendee@eventnest.example', password: 'DemoAttendee24!' },
];

const demoEvents = [
  {
    title: 'Campus Data Science Talk',
    category: 'Academic',
    description: 'A practical introduction to data science with student-led examples.',
    location: 'Learning Commons',
    organizer_name: 'Demo Computing Society',
    hours: [48, 50],
    join_method: 'external_link',
    join_url: 'https://registration.eventnest.example/data-science',
  },
  {
    title: 'Sketching the Campus',
    category: 'Workshop',
    description: 'Bring a pencil and join a short campus drawing session.',
    location: 'Demo Arts Studio',
    organizer_name: 'Demo Arts Club',
    hours: [-1, 8],
    join_method: 'walk_in',
    join_notes: 'Bring your own sketchbook.',
  },
  {
    title: 'Casual Table Tennis',
    category: 'Sports',
    description: 'A relaxed doubles session for beginners.',
    location: 'Demo Sports Hall',
    organizer_name: 'Demo Recreation Club',
    hours: [-96, -94],
    join_method: 'first_come_first_served',
    capacity: 16,
  },
  {
    title: 'Peer Interview Practice',
    category: 'Career',
    description: 'Take turns practising common internship interview questions.',
    location: 'Demo Student Centre',
    organizer_name: 'Demo Careers Club',
    hours: [72, 74],
    join_method: 'email',
    join_email: 'careers@eventnest.example',
  },
];

function seedDemo(db, passwordHashes, now) {
  return withWriteTransaction(db, () => {
    // This tracks completed seed runs even when a demo record has been edited or deleted.
    db.exec('CREATE TABLE IF NOT EXISTS seed_history (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL) STRICT');
    if (db.prepare('SELECT 1 FROM seed_history WHERE name = ?').get('demo-v1')) return false;

    const timestamp = now.toISOString();
    const insertUser = db.prepare(`
      INSERT INTO users (username, email, password_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const [organizerId, attendeeId] = accounts.map(({ username, email }, index) =>
      insertUser.run(username, email, passwordHashes[index], timestamp, timestamp).lastInsertRowid,
    );

    const insertEvent = db.prepare(`
      INSERT INTO events (
        creator_id, title, category, description, location, organizer_name, start_at,
        end_at, join_method, join_url, join_email, capacity, join_notes, created_at, updated_at
      ) VALUES (
        $creator_id, $title, $category, $description, $location, $organizer_name, $start_at,
        $end_at, $join_method, $join_url, $join_email, $capacity, $join_notes, $now, $now
      )
    `);
    const [talkId] = demoEvents.map(({ hours: [start, end], ...event }) =>
      insertEvent.run({
        creator_id: organizerId,
        start_at: new Date(now.getTime() + start * 3600000).toISOString(),
        end_at: new Date(now.getTime() + end * 3600000).toISOString(),
        join_url: null,
        join_email: null,
        capacity: null,
        join_notes: null,
        now: timestamp,
        ...event,
      }).lastInsertRowid,
    );

    db.prepare('INSERT INTO bookmarks (user_id, event_id, note, saved_at) VALUES (?, ?, ?, ?)')
      .run(attendeeId, talkId, 'Bring a notebook.', timestamp);
    db.prepare(`
      INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(talkId, organizerId, 'Room confirmed', 'Meet at the Learning Commons entrance.', timestamp, timestamp);
    db.prepare('INSERT INTO seed_history (name, applied_at) VALUES (?, ?)').run('demo-v1', timestamp);
    return true;
  });
}

const passwordHashes = await Promise.all(accounts.map(({ password }) => hash(password, 10)));
const db = openDatabase(databasePath());
try {
  const applied = seedDemo(db, passwordHashes, new Date());
  console.log(applied ? 'EventNest demo data added.' : 'EventNest demo data was already seeded.');
} finally {
  db.close();
}
