import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  createSessionToken,
  readSessionToken,
  verifySessionToken,
  createSessionId,
  createSession,
  deleteSession,
  isAuthenticated,
  MAX_ITERATIONS,
  PBKDF2_ITERATIONS,
  COOKIE_NAME,
} from '../functions/_lib/auth.js';
import { createTestDb, applyAllMigrations } from './helpers/d1.mjs';

const secret = 'test-session-secret';
const password = 'CorrectHorse123';

test('session tokens verify and carry the session id', async () => {
  const sid = createSessionId();
  const token = await createSessionToken(secret, sid);
  assert.equal(await verifySessionToken(token, secret), true);
  const payload = await readSessionToken(token, secret);
  assert.equal(payload.sid, sid);
  assert.ok(payload.exp > payload.iat);
});

test('forged and tampered sessions are rejected', async () => {
  const sid = createSessionId();
  const token = await createSessionToken(secret, sid);
  assert.equal(await verifySessionToken(token, 'other-secret'), false);
  assert.equal(await verifySessionToken(token.replace(/^./, 'A'), secret), false);
  assert.equal(await verifySessionToken(token + '.extra', secret), false);
  assert.equal(await verifySessionToken('not-a-token', secret), false);
  assert.equal(await verifySessionToken(token, ''), false);
});

test('expired sessions are rejected', async () => {
  const token = await createSessionToken(secret, createSessionId(), -60);
  assert.equal(await verifySessionToken(token, secret), false);
  assert.equal(await readSessionToken(token, secret), null);
});

test('session cookie header name matches the parser', async () => {
  const { d1, db } = createTestDb();
  applyAllMigrations(db);
  const sid = createSessionId();
  await createSession({ CV_DB: d1 }, sid);
  const token = await createSessionToken(secret, sid);
  const request = new Request('https://preview.example/', {
    headers: { Cookie: COOKIE_NAME + '=' + token },
  });
  assert.equal(await isAuthenticated(request, { SESSION_SECRET: secret, CV_DB: d1 }), true);
});

test('isAuthenticated rejects valid signatures without a database session', async () => {
  const { d1, db } = createTestDb();
  applyAllMigrations(db);
  const sid = createSessionId();
  const token = await createSessionToken(secret, sid);
  const request = new Request('https://preview.example/', {
    headers: { Cookie: COOKIE_NAME + '=' + token },
  });
  assert.equal(await isAuthenticated(request, { SESSION_SECRET: secret, CV_DB: d1 }), false);
});

test('deleted and expired database sessions are rejected', async () => {
  const { d1, db } = createTestDb();
  applyAllMigrations(db);
  const env = { SESSION_SECRET: secret, CV_DB: d1 };
  const sid = createSessionId();
  await createSession(env, sid);
  const token = await createSessionToken(secret, sid);
  const request = () =>
    new Request('https://preview.example/', { headers: { Cookie: COOKIE_NAME + '=' + token } });
  assert.equal(await isAuthenticated(request(), env), true);
  await deleteSession(env, sid);
  assert.equal(await isAuthenticated(request(), env), false);

  const expiredSid = createSessionId();
  db.prepare('INSERT INTO sessions (sid, created_at, expires_at) VALUES (?, ?, ?)').run(
    expiredSid,
    0,
    1,
  );
  const expiredToken = await createSessionToken(secret, expiredSid);
  const expiredRequest = new Request('https://preview.example/', {
    headers: { Cookie: COOKIE_NAME + '=' + expiredToken },
  });
  assert.equal(await isAuthenticated(expiredRequest, env), false);
});

test('missing configuration fails closed', async () => {
  const request = new Request('https://preview.example/');
  assert.equal(await isAuthenticated(request, {}), false);
  assert.equal(await isAuthenticated(request, { SESSION_SECRET: secret }), false);
});

test('password hashes use the same parameters as the generator', async () => {
  const hash = await hashPassword(password);
  const parts = hash.split('$');
  assert.equal(parts[0], 'pbkdf2-sha256');
  assert.equal(Number(parts[1]), PBKDF2_ITERATIONS);
  assert.equal(PBKDF2_ITERATIONS, 100000);
  assert.equal(MAX_ITERATIONS, 100000);
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword(password + 'x', hash), false);
});

test('hashes above the Workers iteration limit are rejected, not retried', async () => {
  const hash = await hashPassword(password);
  const parts = hash.split('$');
  parts[1] = '600000';
  assert.equal(await verifyPassword(password, parts.join('$')), false);
});

test('quoted and escaped hashes are normalized', async () => {
  const hash = await hashPassword(password);
  assert.equal(await verifyPassword(password, '"' + hash + '"'), true);
  assert.equal(await verifyPassword(password, hash.replace(/\$/g, '\\$')), true);
  assert.equal(await verifyPassword(password, 'pbkdf2-sha256$100000$bad'), false);
  assert.equal(await verifyPassword(password, 'md5$1$a$b'), false);
});
