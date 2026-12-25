import test from 'node:test';
import assert from 'node:assert/strict';
import { createTestDb, applyMigration, applyAllMigrations } from './helpers/d1.mjs';
import { publishCv } from '../functions/_lib/cv-storage.js';

test('0001_init.sql creates the publishing tables and indexes', () => {
  const { db } = createTestDb();
  applyMigration(db, '0001_init.sql');
  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
  assert.ok(tables.includes('cv_publications'));
  assert.ok(tables.includes('login_attempts'));
  const indexes = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'")
    .all()
    .map((row) => row.name);
  assert.ok(indexes.includes('idx_login_attempts_ip_created'));
  assert.ok(indexes.includes('idx_login_attempts_created'));
});

test('0001_init.sql is idempotent', () => {
  const { db } = createTestDb();
  applyMigration(db, '0001_init.sql');
  assert.doesNotThrow(() => applyMigration(db, '0001_init.sql'));
});

test('migrations allow a publish round trip', async () => {
  const { db, d1 } = createTestDb();
  applyAllMigrations(db);
  const result = await publishCv(
    { CV_DB: d1 },
    { data: { name: 'A', contact: [] }, markup: '<p>x</p>', layout: {} },
  );
  assert.equal(result.version, 1);
});
