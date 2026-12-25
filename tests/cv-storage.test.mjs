import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb, applyAllMigrations } from './helpers/d1.mjs';
import { publishCv, getLatestPublished } from '../functions/_lib/cv-storage.js';

function setup() {
  const { db, d1 } = createTestDb();
  applyAllMigrations(db);
  return { db, env: { CV_DB: d1 } };
}

const body = (name) => ({
  data: { name, contact: [] },
  markup: '<p>' + name + '</p>',
  layout: { accent: '#1478d4' },
});

test('first publish creates version 1', async () => {
  const { env } = setup();
  const result = await publishCv(env, body('A'));
  assert.equal(result.version, 1);
  assert.ok(result.updated_at);
});

test('each publish increments the version by exactly one', async () => {
  const { env } = setup();
  assert.equal((await publishCv(env, body('A'))).version, 1);
  assert.equal((await publishCv(env, body('B'))).version, 2);
  assert.equal((await publishCv(env, body('C'))).version, 3);
});

test('concurrent publishes never share a version number', async () => {
  const { env } = setup();
  await publishCv(env, body('base'));
  const results = await Promise.all([
    publishCv(env, body('one')),
    publishCv(env, body('two')),
    publishCv(env, body('three')),
  ]);
  const versions = results.map((r) => r.version).sort((a, b) => a - b);
  assert.deepEqual(versions, [2, 3, 4]);
});

test('publish uses one atomic batch with a SQL increment', async () => {
  const { env } = setup();
  const statements = [];
  const realBatch = env.CV_DB.batch.bind(env.CV_DB);
  env.CV_DB.batch = (batchStatements) => {
    for (const statement of batchStatements) statements.push(statement.sql);
    return realBatch(batchStatements);
  };
  await publishCv(env, body('A'));
  assert.equal(statements.length, 2);
  assert.match(statements[0], /ON CONFLICT\(id\) DO UPDATE/i);
  assert.match(statements[0], /version\s*=\s*cv_publications\.version\s*\+\s*1/i);
});

test('published row can be read back and stores sanitized content', async () => {
  const { env } = setup();
  await publishCv(env, { data: { name: 'A', contact: [] }, markup: '<p>ok</p>', layout: {} });
  const latest = await getLatestPublished(env);
  assert.equal(latest.version, 1);
  assert.equal(latest.payload.markup, '<p>ok</p>');
});

test('publish stores a version atomically even when the row already has a high version', async () => {
  const { db, env } = setup();
  db.prepare('INSERT INTO cv_publications (id, payload, updated_at, version) VALUES (1, ?, ?, 41)').run('{"data":{},"markup":"","layout":{}}', 'x');
  const result = await publishCv(env, body('A'));
  assert.equal(result.version, 42);
});

test('publish fails safely when the database write fails', async () => {
  const { db, d1 } = createTestDb();
  db.exec('CREATE TABLE cv_publications (id INTEGER PRIMARY KEY, payload TEXT, updated_at TEXT, version INTEGER)');
  const original = d1.batch.bind(d1);
  d1.batch = async () => {
    throw new Error('d1 unavailable');
  };
  await assert.rejects(() => publishCv({ CV_DB: d1 }, body('A')), /d1 unavailable/);
  d1.batch = original;
});
