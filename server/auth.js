import session from 'express-session';
import { withWriteTransaction } from './db/index.js';
import { SQLiteSessionStore } from './db/sessions.js';
import { sendError } from './http.js';

const cookieName = 'eventnest.sid';
const sessionAge = 7 * 24 * 60 * 60 * 1000;
const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

function cookieOptions(secure) {
  return { path: '/', httpOnly: true, sameSite: 'lax', secure };
}

export function createSessionMiddleware(db, { secret, secure }) {
  return session({
    name: cookieName,
    secret,
    store: new SQLiteSessionStore(db),
    resave: false,
    saveUninitialized: false,
    cookie: { ...cookieOptions(secure), maxAge: sessionAge },
  });
}

export function verifyOrigin({ origin, secure }) {
  return (request, response, next) => {
    if (safeMethods.has(request.method)) return next();
    if (request.get('Origin') !== origin) {
      return sendError(response, 403, 'INVALID_ORIGIN', 'Open EventNest at its configured address and try again.');
    }
    if (secure && !request.secure) {
      return sendError(response, 403, 'FORBIDDEN', 'Use the HTTPS address and try again.');
    }
    return next();
  };
}

export function requireAuth(request, response, next) {
  response.set('Cache-Control', 'no-store');
  if (request.session?.userId) return next();
  return sendError(response, 401, 'AUTH_REQUIRED', 'Sign in to continue.');
}

function throwOnError(error) {
  if (error) throw error;
}

export function issueSession(db, request, getUser) {
  const previousSession = request.session;
  try {
    return withWriteTransaction(db, () => {
      const user = getUser();
      if (!user) return null;
      // Our SQLite store completes callbacks synchronously, so registration and its session commit together.
      request.session.regenerate(throwOnError);
      request.session.userId = user.user_id;
      request.session.save(throwOnError);
      return user;
    });
  } catch (error) {
    if (request.session !== previousSession) delete request.session;
    throw error;
  }
}

export function revokeSession(request, response, next) {
  request.session.destroy((error) => {
    if (error) return next(error);
    return clearSession(request, response);
  });
}

export function clearSession(request, response) {
  delete request.session;
  response.clearCookie(cookieName, cookieOptions(request.secure));
  return response.status(204).end();
}
