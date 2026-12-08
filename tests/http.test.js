import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';

test('Express serves the page and reads SQLite health, including a failed query', async (t) => {
  const db = openDatabase(':memory:');
  t.after(() => {
    if (db.isOpen) db.close();
  });
  const origin = 'http://localhost:3000';
  const auth = { origin, secret: 'test-session-secret-not-used-elsewhere', secure: false };
  const server = createApp({ db, auth }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  }));
  const base = `http://127.0.0.1:${server.address().port}`;

  const page = await fetch(base);
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html\b/);
  assert.match(await page.text(), /<h1>Discover what's happening\.<\/h1>/);

  const health = await fetch(`${base}/health`);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await health.json(), { status: 'ok' });

  const unknown = await fetch(`${base}/api/unknown`);
  assert.equal(unknown.status, 404);
  assert.deepEqual(await unknown.json(), { error: { code: 'NOT_FOUND', message: 'API route not found.' } });

  const invalid = await fetch(`${base}/api/unknown`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: '{',
  });
  assert.equal(invalid.status, 400);
  assert.deepEqual(await invalid.json(), { error: { code: 'BAD_REQUEST', message: 'Invalid JSON request.' } });

  db.close();
  const unavailable = await fetch(`${base}/health`);
  assert.equal(unavailable.status, 503);
  assert.equal(unavailable.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await unavailable.json(), {
    error: { code: 'SERVICE_UNAVAILABLE', message: 'Service unavailable.' },
  });
});
