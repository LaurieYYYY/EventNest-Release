import { compare } from 'bcryptjs';
import { Router } from 'express';
import { clearSession, requireAuth } from '../auth.js';
import { prepareProfileWrites, prepareUserAccounts } from '../db/users.js';
import { hasOnlyJsonFields, sendError } from '../http.js';
import { normalizeUsername, validPassword } from '../user-validation.js';

function expiredSession(response) {
  return sendError(response, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
}

function incorrectPassword(response) {
  return sendError(response, 401, 'INVALID_CREDENTIALS', 'The password is incorrect.');
}

export function createProfileRouter({ db, now, covers }) {
  const router = Router();
  const accounts = prepareUserAccounts(db);
  const profile = prepareProfileWrites(db);

  router.get('/me', requireAuth, (request, response) => {
    const user = accounts.profileById(request.session.userId);
    return user ? response.json({ user }) : expiredSession(response);
  });

  router.patch('/me', requireAuth, (request, response) => {
    if (!hasOnlyJsonFields(request, ['username'])) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit only the username.');
    }
    const username = normalizeUsername(request.body?.username);
    if (!username) {
      return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted field.', {
        username: 'Enter 3 to 30 characters.',
      });
    }

    const { userId } = request.session;
    const user = profile.rename(userId, username, now().toISOString());
    if (user) return response.json({ user });
    if (!accounts.profileById(userId)) return expiredSession(response);
    return sendError(response, 409, 'CONFLICT', 'That username is already in use.', {
      username: 'Choose a different username.',
    });
  });

  router.delete('/me', requireAuth, async (request, response) => {
    if (!hasOnlyJsonFields(request, ['password'])) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit only your current password.');
    }
    if (!request.body || !Object.hasOwn(request.body, 'password')) {
      return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted field.', {
        password: 'Enter your current password.',
      });
    }

    const { password } = request.body;
    const { userId } = request.session;
    const sessionId = request.sessionID;
    const passwordHash = profile.passwordById(userId);
    if (!passwordHash) return expiredSession(response);
    if (!validPassword(password) || !await compare(password, passwordHash)) return incorrectPassword(response);

    const { status, coverPaths } = profile.remove(userId, sessionId, passwordHash);
    if (status === 'session-expired') return expiredSession(response);
    if (status === 'credentials-changed') return incorrectPassword(response);
    for (const cover of coverPaths) await covers.remove(cover);
    // The user delete already cascaded to every SQLite session, including this cookie's session.
    return clearSession(request, response);
  });

  return router;
}
