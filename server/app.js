import { fileURLToPath } from 'node:url';
import { posix } from 'node:path';
import express from 'express';
import { createSessionMiddleware, verifyOrigin } from './auth.js';
import { authConfig, uploadDirectory } from './config.js';
import { createCoverStorage } from './covers.js';
import { sendError } from './http.js';
import { createAuthRouter } from './routes/auth.js';
import { createBookmarkRouter } from './routes/bookmarks.js';
import { createEventRouter } from './routes/events.js';
import { createProfileRouter } from './routes/profile.js';
import { createUpdateRouter } from './routes/updates.js';

const clientDirectory = fileURLToPath(new URL('../client/', import.meta.url));
const protectedPages = new Set(['/my-events.html', '/event-form.html', '/bookmarks.html', '/profile.html']);

export function createApp({ db, now = () => new Date(), auth = authConfig(), uploadDir = uploadDirectory(db.location()) }) {
  const app = express();
  const covers = createCoverStorage(uploadDir);
  app.disable('x-powered-by');
  app.disable('etag');
  if (auth.secure) app.set('trust proxy', 1);

  app.get('/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    try {
      db.prepare('SELECT COUNT(*) AS tables FROM sqlite_schema').get();
      return response.json({ status: 'ok' });
    } catch {
      return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Service unavailable.');
    }
  });

  const api = express.Router();
  const session = createSessionMiddleware(db, auth);
  api.use(['/auth', '/users', '/bookmarks', '/events/:eventId/bookmark', '/events/:eventId/updates', '/events/:eventId/cover', '/updates'], (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  api.use(verifyOrigin(auth));
  api.use(express.json());
  api.use((error, _request, response, next) => {
    if (error.status < 400 || error.status >= 500 || !error.status) return next(error);
    return sendError(response, 400, 'BAD_REQUEST', 'Invalid JSON request.');
  });

  api.use(session);
  api.use('/auth', createAuthRouter({ db, now }));
  api.use('/users', createProfileRouter({ db, now, covers }));
  api.use(createEventRouter({ db, sendError, now, covers }));
  api.use(createBookmarkRouter({ db, now }));
  api.use(createUpdateRouter({ db, now }));

  // Mount API routers before the shared API fallback.
  api.use((_request, response) => {
    return sendError(response, 404, 'NOT_FOUND', 'API route not found.');
  });
  app.use('/api', api);

  const coverReference = db.prepare('SELECT 1 FROM events WHERE cover_image_url = ? LIMIT 1');
  app.get('/media/:name', async (request, response) => {
    const url = `/media/${request.params.name}`;
    const image = coverReference.get(url) && await covers.read(url);
    if (!image) return sendError(response, 404, 'NOT_FOUND', 'This cover could not be found.');
    return response.set({
      'Content-Type': 'image/webp',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    }).send(image);
  });
  app.use('/media', (_request, response) => sendError(response, 404, 'NOT_FOUND', 'This cover could not be found.'));

  app.use((request, response, next) => {
    let page;
    try {
      page = posix.normalize(decodeURIComponent(request.path)).replace(/\/$/, '').toLowerCase();
    } catch {
      return next();
    }
    if (!protectedPages.has(page)) return next();

    return session(request, response, (error) => {
      if (error) return next(error);
      response.set('Cache-Control', 'no-store');
      if (request.session?.userId) return next();
      const queryStart = request.originalUrl.indexOf('?');
      const search = queryStart < 0 ? '' : request.originalUrl.slice(queryStart);
      const query = new URLSearchParams({ next: page + search });
      return response.redirect(`/login.html?${query}`);
    });
  });
  app.use(express.static(clientDirectory));
  app.use((error, _request, response, next) => {
    if (response.headersSent) return next(error);
    if (error instanceof URIError && error.status === 400) {
      return sendError(response, 400, 'BAD_REQUEST', 'The URL contains an invalid escape sequence.');
    }
    console.error('Request processing failed.', error.code ?? error.name);
    return sendError(response, 500, 'INTERNAL_ERROR', 'An unexpected error occurred.');
  });

  return app;
}
