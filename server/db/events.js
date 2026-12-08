import { eventFields } from '../events.js';

const PAGE_SIZE = 12;

const eventsWithStatus = `
  WITH events_with_status AS (
    SELECT events.*, CASE
      WHEN $now < start_at THEN 'Upcoming'
      WHEN $now < end_at THEN 'Ongoing'
      ELSE 'Ended'
    END AS status
    FROM events
  )
`;

const publicFields = `
  event.event_id, event.creator_id, event.title, event.category, event.location,
  event.organizer_name, event.start_at, event.end_at, event.cover_image_url, event.status,
  (SELECT COUNT(*) FROM bookmarks WHERE bookmarks.event_id = event.event_id) AS bookmark_count,
  EXISTS (
    SELECT 1 FROM bookmarks WHERE bookmarks.event_id = event.event_id AND user_id = $viewerId
  ) AS is_bookmarked
`;

const filters = `
  WHERE ($category IS NULL OR category = $category)
    AND ($status IS NULL OR status = $status)
    AND ($query = '' OR instr(lower(title), $query) > 0
      OR instr(lower(description), $query) > 0 OR instr(lower(location), $query) > 0
      OR instr(lower(organizer_name), $query) > 0)
`;

const eventOrder = `
  ORDER BY status = 'Ended',
    CASE WHEN status <> 'Ended' THEN start_at END ASC,
    CASE WHEN status = 'Ended' THEN end_at END DESC,
    event_id ASC
`;

export function prepareEventReads(db) {
  const count = db.prepare(`
    ${eventsWithStatus}
    SELECT COUNT(*) AS total FROM events_with_status
    ${filters}
  `);
  const list = db.prepare(`
    ${eventsWithStatus}
    SELECT ${publicFields}
    FROM events_with_status AS event
    ${filters}
    ${eventOrder}
    LIMIT $limit OFFSET $offset
  `);
  const owned = db.prepare(`
    ${eventsWithStatus}
    SELECT ${publicFields}
    FROM events_with_status AS event
    WHERE creator_id = $viewerId
    ${eventOrder}
  `);
  const detail = db.prepare(`
    ${eventsWithStatus}
    SELECT ${publicFields}, description, join_method, join_url, join_email, capacity, join_notes,
      created_at, updated_at
    FROM events_with_status AS event
    WHERE event_id = $eventId
  `);

  return {
    list({ q, category, status, page, now, viewerId = null }) {
      // Match SQLite's ASCII-only lowercase behavior on both sides of the comparison.
      const query = q.replace(/[A-Z]/g, (letter) => letter.toLowerCase());
      const parameters = { query, category, status, now };
      const { total } = count.get(parameters);
      const events = page > Math.ceil(total / PAGE_SIZE) ? [] : list.all({
        ...parameters,
        viewerId,
        limit: PAGE_SIZE,
        offset: (page - 1) * PAGE_SIZE,
      }).map(formatEvent);
      return { events, page, page_size: PAGE_SIZE, total };
    },
    detail(eventId, now, viewerId = null) {
      const event = detail.get({ eventId, now, viewerId });
      return event && formatEvent(event);
    },
    owned(viewerId, now) {
      return owned.all({ viewerId, now }).map(formatEvent);
    },
  };
}

function formatEvent(event) {
  return { ...event, is_bookmarked: Boolean(event.is_bookmarked) };
}

export function prepareBookmarkedEvents(db) {
  const list = db.prepare(`
    ${eventsWithStatus}
    SELECT ${publicFields}, saved.note, saved.saved_at
    FROM bookmarks AS saved
    JOIN events_with_status AS event ON event.event_id = saved.event_id
    WHERE saved.user_id = $viewerId
    ORDER BY saved.saved_at DESC, saved.event_id ASC
  `);
  return (viewerId, now) => list.all({ viewerId, now }).map(({ note, saved_at, ...event }) => ({
    event_id: event.event_id, note, saved_at, event: formatEvent(event),
  }));
}

export function prepareEventWrites(db) {
  // The columns come only from the event field definitions.
  const columns = eventFields.join(', ');
  const parameters = eventFields.map((field) => `$${field}`).join(', ');
  const assignments = eventFields.map((field) => `${field} = $${field}`).join(', ');
  const readEvent = db.prepare(`SELECT creator_id, ${columns} FROM events WHERE event_id = ?`);
  const insertEvent = db.prepare(`
    INSERT INTO events (creator_id, ${columns}, created_at, updated_at)
    VALUES ($creatorId, ${parameters}, $timestamp, $timestamp)
    RETURNING event_id
  `);
  const updateEvent = db.prepare(`
    UPDATE events SET ${assignments}, updated_at = $timestamp
    WHERE event_id = $eventId AND creator_id = $creatorId
  `);
  const deleteEvent = db.prepare('DELETE FROM events WHERE event_id = ? AND creator_id = ?');
  const updateCover = db.prepare(`
    UPDATE events SET cover_image_url = ?, updated_at = ? WHERE event_id = ? AND creator_id = ?
  `);
  return {
    find: (eventId) => readEvent.get(eventId),
    create: (event, creatorId, timestamp) => insertEvent.get({ ...event, creatorId, timestamp }).event_id,
    update: (eventId, event, creatorId, timestamp) => updateEvent.run({ ...event, eventId, creatorId, timestamp }),
    updateCover: (eventId, creatorId, url, timestamp) => updateCover.run(url, timestamp, eventId, creatorId),
    delete: (eventId, creatorId) => deleteEvent.run(eventId, creatorId),
  };
}
