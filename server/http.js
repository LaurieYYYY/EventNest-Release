export function sendError(response, status, code, message, fields) {
  const error = { code, message };
  if (fields) error.fields = fields;
  return response.status(status).json({ error });
}

export function positiveInteger(value) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : null;
}

export function hasOnlyJsonFields(request, allowedFields) {
  const { body } = request;
  if (body === undefined) {
    return !request.get('Transfer-Encoding') && !(Number(request.get('Content-Length')) > 0);
  }
  return body !== null && typeof body === 'object' && !Array.isArray(body)
    && Object.keys(body).every((field) => allowedFields.includes(field));
}
