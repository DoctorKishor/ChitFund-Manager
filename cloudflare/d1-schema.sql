-- Shared Cloudflare D1 schema for emergency master lock (LOCK_STATE_DB)

CREATE TABLE IF NOT EXISTS gate_control (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  state TEXT NOT NULL CHECK (state IN ('live', 'locked')),
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS unlock_rate_limit (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT
);

INSERT OR IGNORE INTO gate_control (id, state, updated_at)
VALUES (1, 'live', CURRENT_TIMESTAMP);

INSERT OR IGNORE INTO unlock_rate_limit (id, failed_attempts, locked_until)
VALUES (1, 0, NULL);
