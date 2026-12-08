import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { prepareBookmarkWrites } from '../db/bookmarks.js';
import { prepareBookmarkedEvents } from '../db/events.js';
import { hasOnlyJsonFields, positiveInteger, sendError } from '../http.js';

function validNote(note) {
  return typeof note === 'string' && Array.from(note).length <= 500;
}

function badNote(response) {
  return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted field.', {
    note: 'Enter a note with no more than 500 characters. Use an empty note to clear it.',
  });
}

function requireEventId(request, response, next) {
  const eventId = positiveInteger(request.params.eventId);
  if (eventId === null) return sendError(response, 400, 'BAD_REQUEST', 'The event ID must be a positive integer.');
  response.locals.eventId = eventId;
  return next();
}

function bookmarkNotFound(response) {
  return sendError(response, 404, 'NOT_FOUND', 'This bookmark could not be found.');
}

export function createBookmarkRouter({ db, now }) {
  const router = Router();
  const listBookmarks = prepareBookmarkedEvents(db);
  const writes = prepareBookmarkWrites(db);

  router.get('/bookmarks', requireAuth, (request, response) => (
    response.json({ bookmarks: listBookmarks(request.session.userId, now().toISOString()) })
  ));

  router.post('/events/:eventId/bookmark', requireAuth, requireEventId, (request, response) => {
    if (!hasOnlyJsonFields(request, ['note'])) return sendError(response, 400, 'BAD_REQUEST', 'Submit only an optional note.');
    const note = request.body && Object.hasOwn(request.body, 'note') ? request.body.note : '';
    if (!validNote(note)) return badNote(response);

    const { missing, bookmark } = writes.create(request.session.userId, response.locals.eventId, note, now().toISOString());
    if (missing) return sendError(response, 404, 'NOT_FOUND', 'This event could not be found.');
    if (!bookmark) return sendError(response, 409, 'CONFLICT', 'You already bookmarked this event.');
    return response.status(201).json({ bookmark });
  });

  router.patch('/bookmarks/:eventId', requireAuth, requireEventId, (request, response) => {
    if (!hasOnlyJsonFields(request, ['note'])) return sendError(response, 400, 'BAD_REQUEST', 'Submit only the note.');
    const note = request.body?.note;
    if (!validNote(note)) return badNote(response);
    const bookmark = writes.update(request.session.userId, response.locals.eventId, note);
    if (!bookmark) return bookmarkNotFound(response);
    return response.json({ bookmark });
  });

  router.delete('/events/:eventId/bookmark', requireAuth, requireEventId, (request, response) => {
    if (!hasOnlyJsonFields(request, [])) return sendError(response, 400, 'BAD_REQUEST', 'Remove requests do not take fields.');
    if (!writes.remove(request.session.userId, response.locals.eventId)) return bookmarkNotFound(response);
    return response.status(204).end();
  });

  return router;
}
