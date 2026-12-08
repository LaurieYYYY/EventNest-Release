export function normalizeUsername(input) {
  if (typeof input !== 'string') return null;
  const username = input.trim();
  const length = Array.from(username).length;
  return length >= 3 && length <= 30 ? username : null;
}

export function validPassword(password) {
  return typeof password === 'string' && Buffer.byteLength(password, 'utf8') <= 72
    && Array.from(password).length >= 8;
}
