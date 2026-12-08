import { withWriteTransaction } from './index.js';

const fields = ['update_id', 'event_id', 'author_id', 'title', 'content', 'created_at', 'updated_at'];
const updateFields = fields.join(', ');
const ownsParent = `
  EXISTS (
    SELECT 1 FROM events
    WHERE events.event_id = event_updates.event_id AND events.creator_id = ?
  )
`;

function ownershipFailure(parent, userId) {
  if (!parent) return 'missing';
  return parent.creator_id === userId ? null : 'forbidden';
}

export function prepareEventUpdates(db) {
  const list = db.prepare(`
    SELECT ${fields.map((field) => `u.${field}`).join(', ')}
    FROM events
    LEFT JOIN event_updates AS u ON u.event_id = events.event_id
    WHERE events.event_id = ?
    ORDER BY u.created_at DESC, u.update_id DESC
  `);
  const event = db.prepare('SELECT creator_id FROM events WHERE event_id = ?');
  const parentOf = db.prepare(`
    SELECT events.creator_id, u.title, u.content
    FROM event_updates AS u
    JOIN events ON events.event_id = u.event_id
    WHERE u.update_id = ?
  `);
  const insert = db.prepare(`
    INSERT INTO event_updates (event_id, author_id, title, content, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    RETURNING ${updateFields}
  `);
  const update = db.prepare(`
    UPDATE event_updates SET title = ?, content = ?, updated_at = ?
    WHERE update_id = ? AND ${ownsParent}
    RETURNING ${updateFields}
  `);
  const remove = db.prepare(`DELETE FROM event_updates WHERE update_id = ? AND ${ownsParent}`);

  return {
    list(eventId) {
      const rows = list.all(eventId);
      return rows.length ? rows.filter(({ update_id }) => update_id !== null) : null;
    },
    create(eventId, userId, { title, content }, timestamp) {
      return withWriteTransaction(db, () => {
        const failure = ownershipFailure(event.get(eventId), userId);
        if (failure) return { failure };
        return { update: insert.get(eventId, userId, title, content, timestamp, timestamp) };
      });
    },
    edit(updateId, userId, fields, timestamp) {
      return withWriteTransaction(db, () => {
        const current = parentOf.get(updateId);
        const failure = ownershipFailure(current, userId);
        if (failure) return { failure };
        const { title, content } = { ...current, ...fields };
        return { update: update.get(title, content, timestamp, updateId, userId) };
      });
    },
    remove(updateId, userId) {
      return withWriteTransaction(db, () => {
        const failure = ownershipFailure(parentOf.get(updateId), userId);
        if (failure) return { failure };
        remove.run(updateId, userId);
        return {};
      });
    },
  };
}
