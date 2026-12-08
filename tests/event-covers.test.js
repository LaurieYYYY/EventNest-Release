import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, readdir, rename, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { createApp } from '../server/app.js';
import { openDatabase } from '../server/db/index.js';

const auth = { origin: 'http://localhost:3000', secret: 'stable-cover-test-only-secret-32-bytes', secure: false };
const password = 'cover test password';
const eventFields = {
  title: 'Cover test', category: 'Workshop', description: 'Make event posters.', location: 'Campus Hall',
  organizer_name: 'Demo Society', start_at: '2027-01-05T09:00:00Z', end_at: '2027-01-05T10:00:00Z',
  join_method: 'walk_in',
};
const publicPath = /^\/media\/[a-f0-9]{32}\.webp$/;

function createPixels(width = 36, height = 24) {
  return sharp({ create: { width, height, channels: 3, background: '#a65b52' } });
}

function coverBody(bytes, type = 'image/png', field = 'cover') {
  const body = new FormData();
  body.append(field, new Blob([bytes], { type }), 'poster.png');
  return body;
}

async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), 'eventnest-cover-'));
  const dbPath = join(directory, 'eventnest.db');
  const uploadDir = join(directory, 'uploads');
  let server;
  let db;

  async function stop() {
    if (!server) return;
    await new Promise((resolve) => server.close(resolve));
    db.close();
    server = undefined;
  }

  async function start() {
    db = openDatabase(dbPath);
    server = createApp({ db, auth, uploadDir }).listen(0, '127.0.0.1');
    await once(server, 'listening');
  }

  t.after(async () => {
    await stop();
    await rm(directory, { recursive: true, force: true });
  });
  await start();

  function request(path, { method = 'GET', cookie, json, body, origin = auth.origin, headers = {} } = {}) {
    const requestHeaders = new Headers(headers);
    if (origin !== null) requestHeaders.set('Origin', origin);
    if (cookie) requestHeaders.set('Cookie', cookie);
    if (json !== undefined) requestHeaders.set('Content-Type', 'application/json');
    return fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method, headers: requestHeaders, body: json === undefined ? body : JSON.stringify(json),
    });
  }

  async function register(username) {
    const response = await request('/api/auth/register', {
      method: 'POST', json: { username, email: `${username}@eventnest.example`, password },
    });
    assert.equal(response.status, 201);
    await response.json();
    return response.headers.get('Set-Cookie').split(';')[0];
  }

  async function createEvent(cookie, fields = {}) {
    const response = await request('/api/events', { method: 'POST', cookie, json: { ...eventFields, ...fields } });
    assert.equal(response.status, 201);
    const { event } = await response.json();
    return `/api/events/${event.event_id}`;
  }

  async function event(path) {
    const response = await request(path);
    assert.equal(response.status, 200);
    return (await response.json()).event;
  }

  async function upload(path, cookie, body) {
    const response = await request(`${path}/cover`, { method: 'POST', cookie, body });
    assert.equal(response.status, 200);
    const { event: saved } = await response.json();
    assert.match(saved.cover_image_url, publicPath);
    return saved.cover_image_url;
  }

  return {
    request, register, createEvent, event, upload, uploadDir, dbPath,
    sql: (sql) => db.exec(sql),
    async restart() { await stop(); await start(); },
  };
}

test('EN09 normalizes JPEG, PNG and WebP, replaces covers, and serves the current cover publicly after restart', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const path = await app.createEvent(owner, { cover_image_url: 'https://example.com/old.png' });
  let previous;
  for (const format of ['jpeg', 'png', 'webp']) {
    const pixels = createPixels(1800, 900);
    if (format === 'jpeg') pixels.withExif({ IFD0: { Copyright: 'Test metadata' } });
    const bytes = await pixels.toFormat(format).toBuffer();
    // The original MIME type and name are ignored; server uses the image bytes.
    const url = await app.upload(path, owner, coverBody(bytes));
    const image = await app.request(url);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('Content-Type'), 'image/webp');
    assert.equal(image.headers.get('X-Content-Type-Options'), 'nosniff');
    const output = Buffer.from(await image.arrayBuffer());
    assert.deepEqual(output, await readFile(join(app.uploadDir, basename(url))));
    const { format: normalized, width, height, exif } = await sharp(output).metadata();
    assert.equal(normalized, 'webp');
    assert.deepEqual([width, height, exif], [1600, 800, undefined]);
    assert.ok(output.length <= 1024 * 1024);
    if (previous) {
      assert.notEqual(url, previous);
      assert.equal((await app.request(previous)).status, 404);
    }
    assert.deepEqual(await readdir(app.uploadDir), [basename(url)]);
    previous = url;
  }
  await app.restart();
  assert.equal((await app.request('/api/auth/me', { cookie: owner }).then((response) => response.json())).user.username, 'owner');
  assert.equal((await app.event(path)).cover_image_url, previous);
  assert.equal((await app.request('/api/events').then((response) => response.json())).events[0].cover_image_url, previous);
  assert.equal((await app.request(previous)).status, 200);
});

test('EN09 validates multipart shape, size, format, animation and decoded pixels without changing the current cover', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const path = await app.createEvent(owner);
  const png = await createPixels().png().toBuffer();
  const url = await app.upload(path, owner, coverBody(png));
  const hugePixels = await createPixels(4100, 4000).png().toBuffer();
  const webpAnimation = await sharp(Buffer.alloc(2 * 2 * 2 * 3).map((_, index) => index * 10), {
    raw: { width: 2, height: 4, channels: 3, pageHeight: 2 },
  }).webp({ delay: [100, 100] }).toBuffer();
  assert.equal((await sharp(webpAnimation).metadata()).pages, 2);
  const twoFiles = coverBody(png);
  twoFiles.append('cover', new Blob([png]), 'second.png');
  const extraField = coverBody(png);
  extraField.append('title', 'unexpected');
  const cases = [
    [400, { body: new FormData() }],
    [400, { body: coverBody(png, 'image/png', 'photo') }],
    [400, { body: twoFiles }],
    [400, { body: extraField }],
    [400, { body: 'invalid multipart body', headers: { 'Content-Type': 'multipart/form-data' } }],
    [413, { body: coverBody(Buffer.alloc(2 * 1024 * 1024 + 1)) }],
    [415, { json: { cover: 'image.png' } }],
    [415, { body: coverBody(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'image/svg+xml') }],
    [415, { body: coverBody(Buffer.from('not a PNG')) }],
    [422, { body: coverBody(png.subarray(0, 24)) }],
    [422, { body: coverBody(hugePixels) }],
    [422, { body: coverBody(webpAnimation, 'image/webp') }],
  ];
  for (const [status, options] of cases) {
    const response = await app.request(`${path}/cover`, { method: 'POST', cookie: owner, ...options });
    assert.equal(response.status, status, JSON.stringify(await response.json()));
    assert.equal((await app.event(path)).cover_image_url, url);
    assert.deepEqual(await readdir(app.uploadDir), [basename(url)]);
  }
  assert.equal((await app.request('/health')).status, 200);
});

test('EN09 authorizes upload and removal, preserves JSON edits, and cleans up removal and URL replacement', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const guestUser = await app.register('other');
  const path = await app.createEvent(owner);
  const png = await createPixels().png().toBuffer();
  const url = await app.upload(path, owner, coverBody(png));
  for (const method of ['POST', 'DELETE']) {
    const body = method === 'POST' ? coverBody(png) : undefined;
    assert.equal((await app.request(`${path}/cover`, { method, body })).status, 401);
    assert.equal((await app.request(`${path}/cover`, { method, body, cookie: guestUser })).status, 403);
    assert.equal((await app.request(`${path}/cover`, { method, body, cookie: owner, origin: null })).status, 403);
    assert.equal((await app.request('/api/events/999/cover', { method, body, cookie: owner })).status, 404);
  }
  assert.deepEqual(await readdir(app.uploadDir), [basename(url)]);

  const patch = (json) => app.request(path, { method: 'PATCH', cookie: owner, json });
  const assign = (path, method) => app.request(path, { method, cookie: guestUser, json: { ...eventFields, cover_image_url: url } });
  assert.equal((await assign('/api/events', 'POST')).status, 422);
  const otherPath = await app.createEvent(guestUser);
  assert.equal((await assign(otherPath, 'PATCH')).status, 422);
  assert.equal((await patch({ cover_image_url: url })).status, 422);
  assert.equal((await patch({ title: 'New title' })).status, 200);
  assert.equal((await app.event(path)).cover_image_url, url);
  assert.equal((await app.event(path)).title, 'New title');

  const external = 'https://example.com/replacement.png';
  assert.equal((await patch({ cover_image_url: external })).status, 200);
  assert.equal((await app.event(path)).cover_image_url, external);
  assert.deepEqual(await readdir(app.uploadDir), []);
  assert.equal((await app.request(url)).status, 404);

  const replacement = await app.upload(path, owner, coverBody(png));
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await app.request(`${path}/cover`, { method: 'DELETE', cookie: owner });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).event.cover_image_url, null);
  }
  assert.equal((await app.request(replacement)).status, 404);
  assert.deepEqual(await readdir(app.uploadDir), []);
  const clearedByPatch = await app.upload(path, owner, coverBody(png));
  assert.equal((await patch({ cover_image_url: null })).status, 200);
  assert.equal((await app.event(path)).cover_image_url, null);
  assert.equal((await app.request(clearedByPatch)).status, 404);
  assert.deepEqual(await readdir(app.uploadDir), []);
});

test('EN09 cleans up only owned covers after successful event and account cascades', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const other = await app.register('other');
  const paths = await Promise.all([app.createEvent(owner), app.createEvent(owner), app.createEvent(other)]);
  const png = await createPixels().png().toBuffer();
  const urls = await Promise.all(paths.map((path, index) => app.upload(path, index < 2 ? owner : other, coverBody(png))));
  const unknown = 'unrelated.webp';
  await writeFile(join(app.uploadDir, unknown), png);
  app.sql("CREATE TRIGGER reject_event_delete BEFORE DELETE ON events BEGIN SELECT RAISE(ABORT, 'test'); END");
  assert.equal((await app.request(paths[0], { method: 'DELETE', cookie: owner })).status, 500);
  assert.equal((await app.request(urls[0])).status, 200);
  app.sql('DROP TRIGGER reject_event_delete');
  assert.equal((await app.request(paths[0], { method: 'DELETE', cookie: owner })).status, 204);
  const removeAccount = (currentPassword) => app.request('/api/users/me', {
    method: 'DELETE', cookie: owner, json: { password: currentPassword },
  });
  assert.equal((await removeAccount('wrong password')).status, 401);
  assert.equal((await app.request(urls[1])).status, 200);
  assert.equal((await removeAccount(password)).status, 204);
  assert.equal((await app.request(paths[1])).status, 404);
  assert.equal((await app.request(urls[0])).status, 404);
  assert.equal((await app.request(urls[1])).status, 404);
  assert.equal((await app.request(urls[2])).status, 200);
  assert.deepEqual((await readdir(app.uploadDir)).sort(), [basename(urls[2]), unknown].sort());
});

test('EN09 rolls back failed uploads, retries on the same event and keeps only the current concurrent replacement', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const path = await app.createEvent(owner);
  const png = await createPixels().png().toBuffer();
  const upload = () => app.request(`${path}/cover`, { method: 'POST', cookie: owner, body: coverBody(png) });
  await writeFile(app.uploadDir, 'not a directory');
  const storageFailure = await upload();
  assert.equal(storageFailure.status, 500);
  assert.doesNotMatch(await storageFailure.text(), /uploads|eventnest-cover-/);
  assert.equal((await app.event(path)).cover_image_url, null);
  await unlink(app.uploadDir);
  const original = await app.upload(path, owner, coverBody(png));
  app.sql("CREATE TRIGGER reject_cover BEFORE UPDATE OF cover_image_url ON events BEGIN SELECT RAISE(ABORT, 'test'); END");
  assert.equal((await upload()).status, 500);
  assert.equal((await app.event(path)).cover_image_url, original);
  assert.deepEqual(await readdir(app.uploadDir), [basename(original)]);
  app.sql('DROP TRIGGER reject_cover');
  for (const response of await Promise.all([upload(), upload()])) assert.equal(response.status, 200);
  const current = (await app.event(path)).cover_image_url;
  assert.notEqual(current, original);
  assert.deepEqual(await readdir(app.uploadDir), [basename(current)]);
  assert.equal((await app.request(current)).status, 200);
});

test('EN09 media rejects missing and arbitrary paths, unreferenced files and symlinks', async (t) => {
  const app = await fixture(t);
  const owner = await app.register('owner');
  const path = await app.createEvent(owner);
  const png = await createPixels().png().toBuffer();
  const url = await app.upload(path, owner, coverBody(png));
  const orphan = `${'a'.repeat(32)}.webp`;
  const file = join(app.uploadDir, basename(url));
  await rename(file, join(app.uploadDir, orphan));
  assert.equal((await app.request(url)).status, 404);
  await symlink(app.dbPath, file);
  for (const badPath of [url, `/media/${orphan}`, '/media/eventnest.db', '/media/..%2Feventnest.db']) {
    assert.equal((await app.request(badPath)).status, 404);
  }
  assert.equal((await app.request(path, { method: 'DELETE', cookie: owner })).status, 204);
  assert.deepEqual(await readdir(app.uploadDir), [orphan]);
  assert.equal((await app.request('/health')).status, 200);
});
