import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createTestDb, applyAllMigrations } from './helpers/d1.mjs';
import { hashPassword, createSessionToken, COOKIE_NAME } from '../functions/_lib/auth.js';
import { onRequest as login } from '../functions/api/auth/login.js';
import { onRequest as logout } from '../functions/api/auth/logout.js';
import { onRequest as session } from '../functions/api/auth/session.js';
import { onRequest as publish } from '../functions/api/cv/publish.js';
import { onRequest as publicCv } from '../functions/api/cv/public.js';

const BASE = 'https://preview.example';
const ORIGIN = BASE;
const PASSWORD = 'CorrectHorse123';
const IP = '203.0.113.9';

async function makeEnv() {
  const { db, d1 } = createTestDb();
  applyAllMigrations(db);
  return {
    db,
    d1,
    env: {
      CV_DB: d1,
      ADMIN_PASSWORD_HASH: await hashPassword(PASSWORD),
      SESSION_SECRET: 'test-session-secret',
    },
  };
}

function request(path, options = {}) {
  const { method = 'GET', origin = ORIGIN, body, cookie, headers = {}, ip = IP } = options;
  const requestHeaders = { ...headers };
  if (origin !== null) requestHeaders.Origin = origin;
  if (cookie) requestHeaders.Cookie = cookie;
  if (ip) requestHeaders['CF-Connecting-IP'] = ip;
  if (body !== undefined && !requestHeaders['Content-Type']) {
    requestHeaders['Content-Type'] = 'application/json';
  }
  return new Request(BASE + path, { method, headers: requestHeaders, body });
}

const loginBody = JSON.stringify({ password: PASSWORD });

async function loggedInCookie(env) {
  const res = await login({ request: request('/api/auth/login', { method: 'POST', body: loginBody }), env });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('Set-Cookie');
  return setCookie.split(';')[0];
}

const validPayload = (name = 'A') =>
  JSON.stringify({
    data: { name, contact: ['a@b.co'] },
    markup: '<p>ok</p>',
    layout: { accent: '#1478d4', split: 70, gap: 6, divider: 'none', sectionGaps: {} },
  });

function publishRequest(cookie, body = validPayload()) {
  return request('/api/cv/publish', {
    method: 'POST',
    cookie,
    body,
    headers: { 'Content-Type': 'application/json' },
  });
}

test('login sets a hardened cookie and creates a server-side session', async () => {
  const { db, env } = await makeEnv();
  const res = await login({ request: request('/api/auth/login', { method: 'POST', body: loginBody }), env });
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('Set-Cookie');
  assert.match(setCookie, /^cv_session=/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /SameSite=Strict/);
  assert.match(setCookie, /Path=\//);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /Max-Age=86400/);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM sessions').get().c, 1);
});

test('login rejects a wrong password and rate limits repeated failures', async () => {
  const { env } = await makeEnv();
  const wrong = JSON.stringify({ password: 'wrong-password' });
  for (let i = 0; i < 5; i++) {
    const res = await login({ request: request('/api/auth/login', { method: 'POST', body: wrong }), env });
    assert.equal(res.status, 401);
  }
  const blocked = await login({ request: request('/api/auth/login', { method: 'POST', body: wrong }), env });
  assert.equal(blocked.status, 429);
  assert.ok(blocked.headers.get('Content-Type').includes('application/json'));
});

test('login rate limiting is per IP', async () => {
  const { env } = await makeEnv();
  const wrong = JSON.stringify({ password: 'wrong-password' });
  for (let i = 0; i < 5; i++) {
    await login({ request: request('/api/auth/login', { method: 'POST', body: wrong, ip: '198.51.100.1' }), env });
  }
  const blocked = await login({ request: request('/api/auth/login', { method: 'POST', body: wrong, ip: '198.51.100.1' }), env });
  assert.equal(blocked.status, 429);
  const other = await login({ request: request('/api/auth/login', { method: 'POST', body: loginBody, ip: '198.51.100.2' }), env });
  assert.equal(other.status, 200);
});

test('login fails closed when the database is unavailable', async () => {
  const res = await login({
    request: request('/api/auth/login', { method: 'POST', body: loginBody }),
    env: { ADMIN_PASSWORD_HASH: 'x', SESSION_SECRET: 'y' },
  });
  assert.equal(res.status, 503);
});

test('login rejects missing and foreign origins', async () => {
  const { env } = await makeEnv();
  const missing = request('/api/auth/login', { method: 'POST', body: loginBody, origin: null });
  assert.equal((await login({ request: missing, env })).status, 403);
  const foreignOrigin = request('/api/auth/login', { method: 'POST', body: loginBody, origin: 'https://evil.example' });
  assert.equal((await login({ request: foreignOrigin, env })).status, 403);
  const nullOrigin = request('/api/auth/login', { method: 'POST', body: loginBody, origin: 'null' });
  assert.equal((await login({ request: nullOrigin, env })).status, 403);
});

test('publish rejects unauthenticated requests even with a valid payload', async () => {
  const { env } = await makeEnv();
  const res = await publish({ request: publishRequest('session=forged'), env });
  assert.equal(res.status, 401);
});

test('publish rejects missing and foreign origins', async () => {
  const { env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  const missing = request('/api/cv/publish', {
    method: 'POST',
    cookie,
    body: validPayload(),
    origin: null,
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await publish({ request: missing, env })).status, 403);
  const foreign = request('/api/cv/publish', {
    method: 'POST',
    cookie,
    body: validPayload(),
    origin: 'https://evil.example',
    headers: { 'Content-Type': 'application/json' },
  });
  assert.equal((await publish({ request: foreign, env })).status, 403);
});

test('authenticated publish stores the CV and the public route reads it', async () => {
  const { env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  const res = await publish({ request: publishRequest(cookie), env });
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.success, true);
  assert.equal(json.version, 1);

  const publicRes = await publicCv({ request: request('/api/cv/public'), env });
  assert.equal(publicRes.status, 200);
  const publicJson = await publicRes.json();
  assert.equal(publicJson.published, true);
  assert.equal(publicJson.version, 1);
  assert.equal(publicJson.markup, '<p>ok</p>');
  assert.equal(publicJson.layout.accent, '#1478d4');
});

test('public route stays accessible without a session and reports an empty state', async () => {
  const { env } = await makeEnv();
  const res = await publicCv({ request: request('/api/cv/public'), env });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).published, false);
});

test('session endpoint reports login state', async () => {
  const { env } = await makeEnv();
  const before = await session({ request: request('/api/auth/session'), env });
  assert.equal((await before.json()).authenticated, false);
  const cookie = await loggedInCookie(env);
  const after = await session({ request: request('/api/auth/session', { cookie }), env });
  assert.equal((await after.json()).authenticated, true);
});

test('logout revokes the server-side session', async () => {
  const { db, env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  assert.equal((await publish({ request: publishRequest(cookie), env })).status, 200);
  const res = await logout({ request: request('/api/auth/logout', { method: 'POST', cookie }), env });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal(db.prepare('SELECT COUNT(*) AS c FROM sessions').get().c, 0);
  assert.equal((await publish({ request: publishRequest(cookie), env })).status, 401);
  const sessionRes = await session({ request: request('/api/auth/session', { cookie }), env });
  assert.equal((await sessionRes.json()).authenticated, false);
});

test('expired sessions cannot publish', async () => {
  const { db, env } = await makeEnv();
  const sid = 'expired-session';
  db.prepare('INSERT INTO sessions (sid, created_at, expires_at) VALUES (?, ?, ?)').run(sid, 0, 1);
  const token = await createSessionToken(env.SESSION_SECRET, sid);
  const cookie = COOKIE_NAME + '=' + token;
  assert.equal((await publish({ request: publishRequest(cookie), env })).status, 401);
});

test('publish enforces the payload size limit before reading the body', async () => {
  const { env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  const values = {
    origin: ORIGIN,
    cookie,
    'content-type': 'application/json',
    'content-length': String(4 * 1024 * 1024),
    'cf-connecting-ip': IP,
  };
  let bodyRead = false;
  const fakeRequest = {
    url: BASE + '/api/cv/publish',
    method: 'POST',
    headers: {
      get: (name) => (Object.prototype.hasOwnProperty.call(values, name.toLowerCase()) ? values[name.toLowerCase()] : null),
    },
    text: async () => {
      bodyRead = true;
      return '{}';
    },
  };
  const res = await publish({ request: fakeRequest, env });
  assert.equal(res.status, 413);
  assert.equal(bodyRead, false);
});

test('publish rejects invalid payloads', async () => {
  const { env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  const bad = JSON.stringify({ data: { name: '' }, markup: '<p>x</p>', layout: {} });
  const res = await publish({ request: publishRequest(cookie, bad), env });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, 'invalid_payload');
});

test('publish rate limiting returns 429', async () => {
  const { env } = await makeEnv();
  const cookie = await loggedInCookie(env);
  for (let i = 0; i < 10; i++) {
    const res = await publish({ request: publishRequest(cookie, validPayload('v' + i)), env });
    assert.equal(res.status, 200);
  }
  const blocked = await publish({ request: publishRequest(cookie, validPayload('last')), env });
  assert.equal(blocked.status, 429);
});

test('the public diagnostics endpoint is gone', () => {
  assert.equal(existsSync('functions/api/auth/diag.js'), false);
});

test('draft autosave never calls the publish or login API', () => {
  const source = readFileSync('cv/studio.js', 'utf8');
  const start = source.indexOf('function saveLocal()');
  assert.ok(start > 0);
  const end = source.indexOf('\n  }', start);
  const body = source.slice(start, end);
  assert.ok(body.includes('localStorage.setItem'));
  assert.ok(!body.includes('fetch('));
  assert.equal(source.split('/api/cv/publish').length - 1, 1);
  const publishCall = source.indexOf("fetch('/api/cv/publish'");
  const publishFn = source.indexOf('async function doPublish()');
  assert.ok(publishFn > 0 && publishCall > publishFn);
});
