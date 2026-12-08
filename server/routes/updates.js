import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { prepareEventUpdates } from '../db/updates.js';
import { hasOnlyJsonFields, positiveInteger, sendError } from '../http.js';

const limits = { title: 120, content: 5000 };
const writableFields = Object.keys(limits);

export function validateUpdateText(body, partial) {
  const fields = {};
  const errors = {};
  for (const [name, limit] of Object.entries(limits)) {
    if (partial && !Object.hasOwn(body, name)) continue;
    const value = typeof body[name] === 'string' ? body[name].trim() : '';
    if (!value || Array.from(value).length > limit) {
      errors[name] = `Enter 1 to ${limit} characters.`;
    } else {
      fields[name] = value;
    }
  }
  return { fields, errors };
}

function requireId(param) {
  return (request, response, next) => {
    const id = positiveInteger(request.params[param]);
    if (id === null) {
      const resource = param === 'eventId' ? 'event' : 'update';
      return sendError(response, 400, 'BAD_REQUEST', `The ${resource} ID must be a positive integer.`);
    }
    response.locals.id = id;
    return next();
  };
}

function respond(response, result, status, resource) {
  if (result.failure === 'missing') return sendError(response, 404, 'NOT_FOUND', `This ${resource} could not be found.`);
  if (result.failure === 'forbidden') {
    return sendError(response, 403, 'FORBIDDEN', 'Only the event creator can manage its updates.');
  }
  return status === 204 ? response.status(204).end() : response.status(status).json({ update: result.update });
}

export function createUpdateRouter({ db, now }) {
  const router = Router();
  const updates = prepareEventUpdates(db);

  router.get('/events/:eventId/updates', requireId('eventId'), (_request, response) => {
    const list = updates.list(response.locals.id);
    if (!list) return sendError(response, 404, 'NOT_FOUND', 'This event could not be found.');
    return response.json({ updates: list });
  });

  router.post('/events/:eventId/updates', requireAuth, requireId('eventId'), (request, response) => {
    if (!hasOnlyJsonFields(request, writableFields)) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit the update title and content only.');
    }
    const { fields, errors } = validateUpdateText(request.body ?? {}, false);
    if (Object.keys(errors).length) {
      return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted fields.', errors);
    }
    const result = updates.create(response.locals.id, request.session.userId, fields, now().toISOString());
    return respond(response, result, 201, 'event');
  });

  router.patch('/updates/:updateId', requireAuth, requireId('updateId'), (request, response) => {
    if (!hasOnlyJsonFields(request, writableFields) || !Object.keys(request.body ?? {}).length) {
      return sendError(response, 400, 'BAD_REQUEST', 'Submit at least one editable update field.');
    }
    const { fields, errors } = validateUpdateText(request.body, true);
    if (Object.keys(errors).length) {
      return sendError(response, 422, 'VALIDATION_ERROR', 'Check the highlighted fields.', errors);
    }
    const result = updates.edit(response.locals.id, request.session.userId, fields, now().toISOString());
    return respond(response, result, 200, 'update');
  });

  router.delete('/updates/:updateId', requireAuth, requireId('updateId'), (request, response) => {
    if (!hasOnlyJsonFields(request, [])) {
      return sendError(response, 400, 'BAD_REQUEST', 'Delete requests do not take update fields.');
    }
    return respond(response, updates.remove(response.locals.id, request.session.userId), 204, 'update');
  });

  return router;
}
