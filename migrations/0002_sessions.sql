-- Server-side sessions (logout revocation) and publish rate limiting.
-- Apply with the same commands as 0001_init.sql.

CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_expires
  ON sessions (expires_at);

-- Publishes per IP, used by the publish rate limiter.
CREATE TABLE IF NOT EXISTS publish_attempts (
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_publish_attempts_ip_created
  ON publish_attempts (ip, created_at);

CREATE INDEX IF NOT EXISTS idx_publish_attempts_created
  ON publish_attempts (created_at);
