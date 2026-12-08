import { compare, hash } from 'bcryptjs';
import { Router } from 'express';
import { issueSession, requireAuth, revokeSession } from '../auth.js';
import { prepareUserAccounts } from '../db/users.js';
import { sendError } from '../http.js';
import { normalizeUsername, validPassword } from '../user-validation.js';

const passwordRounds = 10;
// Match the normal bcrypt cost when the email has no account.
const dummyHash = '$2b$10$lIy8v3hD4Z3TUQWE4CQrMOc86RjE2KwHEcJHnuv/uYQJBVw86V32C';

function hasOnlyFields(data, fields) {
  return data === undefined || (data !== null && typeof data === 'object'
    && !Array.isArray(data) && Object.keys(data).every((key) => fields.includes(key)));
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@\p{Cc}]+@[^\s@\p{Cc}]+\.[^\s@\p{Cc}]+$/u.test(email) ? email : null;
}

export function createAuthRouter({ db, now }) {
  const router = Router();
  const users = prepareUserAccounts(db);

  router.get('/me', (request, response) => {
    const user = request.session.userId ? users.profileById(request.session.userId) : null;
    return response.json({ user: user ?? null });
  });

  router.post('/register', async (request, response) => {
    if (!hasOnlyFields(request.body, ['username', 'email', 'password'])) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit a username, email and password.');
    }
    const body = request.body ?? {};
    const username = normalizeUsername(body.username);
    const email = normalizeEmail(body.email);
    const fields = {};

    if (!username) fields.username = 'Enter 3 to 30 characters.';
    if (!email) fields.email = 'Enter a valid email address.';
    if (!validPassword(body.password)) fields.password = 'Use at least 8 characters and no more than 72 bytes.';
    if (Object.keys(fields).length) {
      return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted fields.', fields);
    }

    const passwordHash = await hash(body.password, passwordRounds);
    const timestamp = now().toISOString();
    const user = issueSession(db, request, () => users.create({ username, email, passwordHash, timestamp }));
    if (!user) {
      return sendError(response, 409, 'CONFLICT', 'That username or email is already in use.');
    }
    return response.status(201).json({ user });
  });

  router.post('/login', async (request, response) => {
    if (!hasOnlyFields(request.body, ['email', 'password'])) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit an email and password.');
    }
    const { email: inputEmail, password } = request.body ?? {};
    const email = normalizeEmail(inputEmail);
    if (email && validPassword(password)) {
      const account = users.credentials(email);
      const matches = await compare(password, account?.password_hash ?? dummyHash);
      if (account && matches) {
        const user = issueSession(db, request, () => users.profileById(account.user_id));
        if (user) return response.json({ user });
      }
    }
    return sendError(response, 401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.');
  });

  router.post('/logout', requireAuth, revokeSession);

  return router;
}
