import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';

export function databasePath() {
  return process.env.DB_PATH || './data/eventnest.db';
}

export function uploadDirectory(dbPath) {
  return process.env.UPLOAD_DIR || join(dirname(dbPath || databasePath()), 'uploads');
}

export function serverPort() {
  const value = process.env.PORT || '3000';
  const port = Number(value);
  if (!/^\d+$/.test(value) || port < 1 || port > 65535) {
    throw new Error('PORT must be a number between 1 and 65535.');
  }
  return port;
}
export function authConfig(port = serverPort()) {
  const secure = process.env.NODE_ENV === 'production';
  const configuredOrigin = process.env.APP_ORIGIN;
  const secret = process.env.SESSION_SECRET || '';

  if (secure && !configuredOrigin) throw new Error('APP_ORIGIN is required in production.');
  if ((secure || secret) && Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('SESSION_SECRET must be at least 32 bytes.');
  }

  const origin = new URL(configuredOrigin || `http://localhost:${port}`);
  const allowedProtocol = origin.protocol === 'https:' || (!secure && origin.protocol === 'http:');
  if (!allowedProtocol || origin.href !== `${origin.origin}/`) {
    throw new Error('APP_ORIGIN must be the base URL for EventNest and use HTTPS in production.');
  }

  return {
    origin: origin.origin,
    secret: secret || randomBytes(32).toString('hex'),
    secure,
  };
}
