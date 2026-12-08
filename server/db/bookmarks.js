import { withWriteTransaction } from './index.js';

export function prepareBookmarkWrites(db) {
  const eventExists = db.prepare('SELECT 1 FROM events WHERE event_id = ?');
  const insert = db.prepare(`
    INSERT INTO bookmarks (user_id, event_id, note, saved_at) VALUES (?, ?, ?, ?)
    ON CONFLICT(user_id, event_id) DO NOTHING
    RETURNING event_id, note, saved_at
  `);
  const update = db.prepare(`
    UPDATE bookmarks SET note = ? WHERE user_id = ? AND event_id = ?
    RETURNING event_id, note, saved_at
  `);
  const remove = db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND event_id = ?');

  return {
    create(userId, eventId, note, savedAt) {
      // Keep the event check and insert together so a cascading delete cannot race creation.
      return withWriteTransaction(db, () => {
        if (!eventExists.get(eventId)) return { missing: true };
        return { bookmark: insert.get(userId, eventId, note, savedAt) };
      });
    },
    update: (userId, eventId, note) => update.get(note, userId, eventId),
    remove: (userId, eventId) => remove.run(userId, eventId).changes > 0,
  };
}
