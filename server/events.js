export const categories = new Set(['Academic', 'Career', 'Workshop', 'Club', 'Sports', 'Other']);
const joinMethods = new Set(['external_link', 'walk_in', 'first_come_first_served', 'email']);

export const eventFields = [
  'title', 'category', 'description', 'location', 'organizer_name', 'start_at', 'end_at',
  'join_method', 'join_url', 'join_email', 'capacity', 'join_notes', 'cover_image_url',
];

const instantPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/;

function canonicalInstant(value) {
  if (typeof value !== 'string') return null;
  const match = instantPattern.exec(value);
  if (!match) return null;
  const [year, month, day, hour, minute, second = 0] = match.slice(1, 7).map((part) => (
    part === undefined ? undefined : Number(part)
  ));
  if (year < 1 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  // Date.parse can roll a nonexistent day into the next month.
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month, 0);
  if (day > calendar.getUTCDate()) return null;

  const instant = new Date(value);
  const utcYear = instant.getUTCFullYear();
  return utcYear >= 1 && utcYear <= 9999 ? instant.toISOString() : null;
}

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const text = value.trim();
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password ? text : null;
  } catch {
    return null;
  }
}

function emailAddress(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim();
  return email.length <= 254 && /^[^\s@?&#/\\\p{Cc}]+@[^\s@?&#/\\\p{Cc}]+\.[^\s@?&#/\\\p{Cc}]+$/u.test(email)
    ? email : null;
}

export function validateEvent(values, supplied) {
  const event = Object.fromEntries(eventFields.map((field) => [field, values[field] ?? null]));
  const errors = {};

  for (const field of ['title', 'location', 'organizer_name', 'description']) {
    const max = field === 'description' ? 5000 : 120;
    const input = event[field];
    const trimmed = typeof input === 'string' ? input.trim() : '';
    const text = field === 'description' ? input : trimmed;
    if (!trimmed || Array.from(text).length > max) {
      errors[field] = `Enter 1 to ${max} characters.`;
    } else {
      event[field] = text;
    }
  }

  if (!categories.has(event.category)) errors.category = 'Choose an event category.';
  for (const field of ['start_at', 'end_at']) {
    event[field] = canonicalInstant(event[field]);
    if (!event[field]) errors[field] = 'Enter a valid date and time with a time zone.';
  }
  if (event.start_at && event.end_at && event.end_at <= event.start_at) {
    errors.end_at = 'End time must be later than start time.';
  }

  if (!joinMethods.has(event.join_method)) errors.join_method = 'Choose how to join the event.';
  event.join_url = event.join_method === 'external_link' ? httpsUrl(event.join_url) : null;
  event.join_email = event.join_method === 'email' ? emailAddress(event.join_email) : null;
  if (event.join_method === 'external_link' && !event.join_url) errors.join_url = 'Enter a valid HTTPS registration link.';
  if (event.join_method === 'email' && !event.join_email) errors.join_email = 'Enter a valid organizer email address.';

  if (event.join_method === 'first_come_first_served') {
    if (event.capacity !== null && (!Number.isSafeInteger(event.capacity) || event.capacity < 1)) {
      errors.capacity = 'Enter a positive whole number.';
    }
  } else {
    if (supplied.capacity != null) errors.capacity = 'Capacity is available for first-come, first-served events.';
    event.capacity = null;
  }

  if (event.join_notes !== null && (typeof event.join_notes !== 'string' || Array.from(event.join_notes).length > 500)) {
    errors.join_notes = 'Use no more than 500 characters.';
  }
  if (Object.hasOwn(supplied, 'cover_image_url') && event.cover_image_url !== null) {
    event.cover_image_url = httpsUrl(event.cover_image_url);
    if (!event.cover_image_url) errors.cover_image_url = 'Enter a valid HTTPS image link.';
  }

  return { event, errors };
}
