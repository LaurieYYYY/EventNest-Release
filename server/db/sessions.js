import session from 'express-session';

export class SQLiteSessionStore extends session.Store {
  constructor(db) {
    super();
    this.readSession = db.prepare('SELECT data FROM sessions WHERE sid = ? AND expires_at > ?');
    this.saveSession = db.prepare(`
      INSERT INTO sessions (sid, user_id, data, expires_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(sid) DO UPDATE SET
        user_id = excluded.user_id, data = excluded.data, expires_at = excluded.expires_at
    `);
    this.deleteSession = db.prepare('DELETE FROM sessions WHERE sid = ?');
    this.deleteExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');
  }

  get(sid, callback) {
    let value;
    try {
      const row = this.readSession.get(sid, Date.now());
      value = row ? JSON.parse(row.data) : null;
    } catch (error) {
      return callback(error);
    }
    callback(null, value);
  }

  set(sid, value, callback) {
    try {
      this.deleteExpired.run(Date.now());
      this.saveSession.run(sid, value.userId, JSON.stringify(value), Date.parse(value.cookie.expires));
    } catch (error) {
      return callback(error);
    }
    callback();
  }

  destroy(sid, callback) {
    try {
      this.deleteSession.run(sid);
    } catch (error) {
      return callback(error);
    }
    callback();
  }
}
