import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { processCover } from '../covers.js';
import { prepareEventReads, prepareEventWrites } from '../db/events.js';
import { withWriteTransaction } from '../db/index.js';
import { categories, eventFields, validateEvent } from '../events.js';
import { hasOnlyJsonFields, positiveInteger } from '../http.js';

const statuses = new Set(['Upcoming', 'Ongoing', 'Ended']);
const queryFields = new Set(['q', 'category', 'status', 'page']);
const writableFields = new Set(eventFields);

function validBody(body, partial) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) return false;
  const fields = Object.keys(body);
  return (!partial || fields.length > 0) && fields.every((field) => writableFields.has(field));
}

function validationFailure(errors) {
  return {
    status: 422, code: 'VALIDATION_ERROR', message: 'Check the highlighted fields.', fields: errors,
  };
}

function ownershipFailure(event, userId) {
  if (!event) return { status: 404, code: 'NOT_FOUND', message: 'This event could not be found.' };
  if (event.creator_id !== userId) {
    return { status: 403, code: 'FORBIDDEN', message: 'Only the event creator can make changes.' };
  }
  return null;
}

export function createEventRouter({ db, sendError, now, covers }) {
  const router = Router();
  const events = prepareEventReads(db);
  const writes = prepareEventWrites(db);
  let activeUploads = 0;

  function sendMutation(response, { status, event, code, message, fields }) {
    if (code) return sendError(response, status, code, message, fields);
    if (status === 204) return response.status(204).end();
    return response.status(status).json({ event });
  }

  function requireCoverOwner(request, response, next) {
    const eventId = positiveInteger(request.params.eventId);
    if (eventId === null) return sendError(response, 400, 'BAD_REQUEST', 'The event ID must be a positive integer.');
    const failure = ownershipFailure(writes.find(eventId), request.session.userId);
    if (failure) return sendMutation(response, failure);
    response.locals.eventId = eventId;
    return next();
  }

  async function changeCover(eventId, userId, url) {
    let result;
    try {
      result = withWriteTransaction(db, () => {
        // An upload may finish after another request changed or deleted the event.
        const current = writes.find(eventId);
        const failure = ownershipFailure(current, userId);
        if (failure) return failure;
        const timestamp = now().toISOString();
        if (current.cover_image_url !== url) writes.updateCover(eventId, userId, url, timestamp);
        return { status: 200, event: events.detail(eventId, timestamp, userId), oldCover: current.cover_image_url };
      });
    } catch (error) {
      await covers.remove(url);
      throw error;
    }
    await covers.remove(result.code ? url : result.oldCover);
    return result;
  }

  router.get('/events', (request, response) => {
    const query = request.query;
    if (Object.entries(query).some(([name, value]) => !queryFields.has(name) || typeof value !== 'string')) {
      return sendError(response, 400, 'BAD_REQUEST', 'Use each supported filter at most once.');
    }
    const { q = '', category = null, status = null, page = '1' } = query;
    const keyword = q.trim();
    const pageNumber = positiveInteger(page);
    if (Array.from(keyword).length > 100 ||
        (category !== null && !categories.has(category)) ||
        (status !== null && !statuses.has(status)) ||
        pageNumber === null) {
      return sendError(response, 400, 'BAD_REQUEST', 'Enter a valid keyword, category, status and page.');
    }

    response.set('Cache-Control', 'no-store');
    return response.json(events.list({
      q: keyword, category, status, page: pageNumber, now: now().toISOString(), viewerId: request.session.userId,
    }));
  });

  router.get('/events/:eventId', (request, response) => {
    const eventId = positiveInteger(request.params.eventId);
    if (eventId === null) {
      return sendError(response, 400, 'BAD_REQUEST', 'The event ID must be a positive integer.');
    }

    const event = events.detail(eventId, now().toISOString(), request.session.userId);
    if (!event) {
      return sendError(response, 404, 'NOT_FOUND', 'This event could not be found.');
    }
    response.set('Cache-Control', 'no-store');
    return response.json({ event });
  });

  router.get('/my/events', requireAuth, (request, response) => (
    response.json({ events: events.owned(request.session.userId, now().toISOString()) })
  ));

  router.post('/events', requireAuth, (request, response) => {
    if (!validBody(request.body, false)) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit an object with event fields only.');
    }
    const { event, errors } = validateEvent(request.body, request.body);
    if (Object.keys(errors).length) return sendMutation(response, validationFailure(errors));

    const userId = request.session.userId;
    const timestamp = now().toISOString();
    const created = withWriteTransaction(db, () => {
      const eventId = writes.create(event, userId, timestamp);
      return { status: 201, event: events.detail(eventId, timestamp, userId) };
    });
    return sendMutation(response, created);
  });

  router.patch('/events/:eventId', requireAuth, async (request, response) => {
    const eventId = positiveInteger(request.params.eventId);
    if (eventId === null) {
      return sendError(response, 400, 'BAD_REQUEST', 'The event ID must be a positive integer.');
    }
    if (!validBody(request.body, true)) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit at least one editable event field.');
    }
    const userId = request.session.userId;
    const timestamp = now().toISOString();
    const result = withWriteTransaction(db, () => {
      const current = writes.find(eventId);
      const failure = ownershipFailure(current, userId);
      if (failure) return failure;
      const { event, errors } = validateEvent({ ...current, ...request.body }, request.body);
      if (Object.keys(errors).length) return validationFailure(errors);
      writes.update(eventId, event, userId, timestamp);
      return {
        status: 200, event: events.detail(eventId, timestamp, userId),
        oldCover: current.cover_image_url === event.cover_image_url ? null : current.cover_image_url,
      };
    });
    await covers.remove(result.oldCover);
    return sendMutation(response, result);
  });

  router.delete('/events/:eventId', requireAuth, async (request, response) => {
    const eventId = positiveInteger(request.params.eventId);
    if (eventId === null) {
      return sendError(response, 400, 'BAD_REQUEST', 'The event ID must be a positive integer.');
    }
    if (request.body !== undefined && (!validBody(request.body, false) || Object.keys(request.body).length)) {
      return sendError(response, 400, 'BAD_REQUEST', 'Delete requests do not take event fields.');
    }
    const result = withWriteTransaction(db, () => {
      const userId = request.session.userId;
      const current = writes.find(eventId);
      const failure = ownershipFailure(current, userId);
      if (failure) return failure;
      writes.delete(eventId, userId);
      return { status: 204, oldCover: current.cover_image_url };
    });
    await covers.remove(result.oldCover);
    return sendMutation(response, result);
  });

  router.post('/events/:eventId/cover', requireAuth, requireCoverOwner, async (request, response) => {
    if (activeUploads >= 4) {
      return sendError(response, 503, 'SERVICE_UNAVAILABLE', 'Uploads are busy. Try again shortly.');
    }
    activeUploads++;
    try {
      const result = await processCover(request, response);
      if (request.destroyed && !request.complete) return;
      if (result.code) return sendMutation(response, result);
      const url = await covers.write(result.output);
      return sendMutation(response, await changeCover(response.locals.eventId, request.session.userId, url));
    } finally {
      activeUploads--;
    }
  });

  router.delete('/events/:eventId/cover', requireAuth, requireCoverOwner, async (request, response) => {
    if (!hasOnlyJsonFields(request, [])) return sendError(response, 400, 'BAD_REQUEST', 'Submit no cover fields.');
    return sendMutation(response, await changeCover(response.locals.eventId, request.session.userId, null));
  });

  return router;
}
