-- CV publishing schema.
-- Apply with:
--   Preview:    npx wrangler d1 migrations apply rainier-cv-preview --remote
--   Local dev:  npx wrangler d1 migrations apply rainier-cv-preview --local
--   Production: npx wrangler d1 migrations apply rainier-cv-production --remote
-- Do not apply this file to Production until the deploy is approved.

CREATE TABLE IF NOT EXISTS cv_publications (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

-- Failed login attempts, used by the login rate limiter.
CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_created
  ON login_attempts (ip, created_at);

CREATE INDEX IF NOT EXISTS idx_login_attempts_created
  ON login_attempts (created_at);
