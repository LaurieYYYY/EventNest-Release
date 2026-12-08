import { withWriteTransaction } from './index.js';

const profileFields = 'user_id, username, email, created_at, updated_at';

export function prepareUserAccounts(db) {
  const createUser = db.prepare(`
    INSERT INTO users (username, email, password_hash, created_at, updated_at)
    VALUES ($username, $email, $passwordHash, $timestamp, $timestamp)
    ON CONFLICT DO NOTHING
    RETURNING ${profileFields}
  `);
  const credentials = db.prepare('SELECT user_id, password_hash FROM users WHERE email = ?');
  const profileById = db.prepare(`SELECT ${profileFields} FROM users WHERE user_id = ?`);

  return {
    create: (user) => createUser.get(user),
    credentials: (email) => credentials.get(email),
    profileById: (id) => profileById.get(id),
  };
}

export function prepareProfileWrites(db) {
  const rename = db.prepare(`
    UPDATE users SET username = $username, updated_at = $timestamp
    WHERE user_id = $userId AND NOT EXISTS (
      SELECT 1 FROM users AS other WHERE other.username = $username AND other.user_id <> $userId
    )
    RETURNING ${profileFields}
  `);
  const password = db.prepare('SELECT password_hash FROM users WHERE user_id = ?');
  const liveSession = db.prepare('SELECT 1 FROM sessions WHERE sid = ? AND user_id = ? AND expires_at > ?');
  const remove = db.prepare('DELETE FROM users WHERE user_id = ? AND password_hash = ?');
  const ownedCovers = db.prepare('SELECT cover_image_url FROM events WHERE creator_id = ? AND cover_image_url IS NOT NULL');

  return {
    rename: (userId, username, timestamp) => rename.get({ userId, username, timestamp }),
    passwordById: (userId) => password.get(userId)?.password_hash,
    remove(userId, sessionId, passwordHash) {
      return withWriteTransaction(db, () => {
        // The session may expire or be revoked while bcrypt compares the password.
        if (!liveSession.get(sessionId, userId, Date.now())) return { status: 'session-expired' };
        const coverPaths = ownedCovers.all(userId).map((event) => event.cover_image_url);
        if (!remove.run(userId, passwordHash).changes) return { status: 'credentials-changed' };
        return { status: 'deleted', coverPaths };
      });
    },
  };
}
