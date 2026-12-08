CREATE TABLE users (
  user_id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE TABLE events (
  event_id INTEGER PRIMARY KEY AUTOINCREMENT,
  creator_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('Academic', 'Career', 'Workshop', 'Club', 'Sports', 'Other')),
  description TEXT NOT NULL,
  location TEXT NOT NULL,
  organizer_name TEXT NOT NULL,
  start_at TEXT NOT NULL,
  end_at TEXT NOT NULL,
  cover_image_url TEXT,
  join_method TEXT NOT NULL CHECK (join_method IN ('external_link', 'walk_in', 'first_come_first_served', 'email')),
  join_url TEXT,
  join_email TEXT,
  capacity INTEGER CHECK (capacity IS NULL OR capacity > 0),
  join_notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  CHECK (start_at < end_at)
) STRICT;

CREATE TABLE bookmarks (
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  event_id INTEGER NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  note TEXT NOT NULL DEFAULT '' CHECK (length(note) <= 500),
  saved_at TEXT NOT NULL,
  PRIMARY KEY (user_id, event_id)
) STRICT;

CREATE TABLE event_updates (
  update_id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_id INTEGER NOT NULL REFERENCES events(event_id) ON DELETE CASCADE,
  author_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;

CREATE INDEX events_by_creator ON events(creator_id);
CREATE INDEX bookmarks_by_event ON bookmarks(event_id);
CREATE INDEX event_updates_by_event ON event_updates(event_id, created_at DESC, update_id DESC);
CREATE INDEX event_updates_by_author ON event_updates(author_id);
