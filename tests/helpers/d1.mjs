// Minimal D1-compatible adapter backed by node:sqlite, for tests only.
// It supports the subset of the D1 API used by functions/_lib: prepare(),
// bind(), first(), run(), all() and batch() (inside a transaction).
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

class TestStatement {
  constructor(db, sql, params = []) {
    this.db = db;
    this.sql = sql;
    this.params = params;
  }

  bind(...params) {
    return new TestStatement(this.db, this.sql, params);
  }

  async first(column) {
    const row = this.db.prepare(this.sql).get(...this.params);
    if (!row) return null;
    if (column) return Object.prototype.hasOwnProperty.call(row, column) ? row[column] : null;
    return row;
  }

  async all() {
    const rows = this.db.prepare(this.sql).all(...this.params);
    return { success: true, results: rows, meta: {} };
  }

  async run() {
    const info = this.db.prepare(this.sql).run(...this.params);
    return {
      success: true,
      results: [],
      meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
    };
  }
}

function resultFor(db, statement) {
  const sql = statement.sql.trim().toLowerCase();
  if (sql.startsWith('select') || /\breturning\b/.test(sql)) {
    return { success: true, results: db.prepare(statement.sql).all(...statement.params), meta: {} };
  }
  const info = db.prepare(statement.sql).run(...statement.params);
  return {
    success: true,
    results: [],
    meta: { changes: Number(info.changes), last_row_id: Number(info.lastInsertRowid) },
  };
}

class TestD1 {
  constructor(db) {
    this.db = db;
  }

  prepare(sql) {
    return new TestStatement(this.db, sql);
  }

  async batch(statements) {
    this.db.exec('BEGIN');
    try {
      const results = statements.map((statement) => resultFor(this.db, statement));
      this.db.exec('COMMIT');
      return results;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async exec(sql) {
    this.db.exec(sql);
  }
}

export function createTestDb() {
  const db = new DatabaseSync(':memory:');
  const d1 = new TestD1(db);
  return { db, d1 };
}

export function applyMigration(db, name) {
  const sql = readFileSync(join(root, 'migrations', name), 'utf8');
  db.exec(sql);
}

export function applyAllMigrations(db) {
  const files = ['0001_init.sql', '0002_sessions.sql'];
  for (const file of files) {
    try {
      applyMigration(db, file);
    } catch (error) {
      if (!String(error.message).includes('no such file')) throw error;
    }
  }
}
