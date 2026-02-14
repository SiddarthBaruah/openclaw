/**
 * SQL schema for router SQLite DB.
 * Stores users (phone -> userId), sessions (userId -> sessionId), invite codes, pending auth.
 */

export const ROUTER_SCHEMA_VERSION = 1;

export const CREATE_TABLES = `
-- Users: one row per distinct user (phone unique per deployment)
CREATE TABLE IF NOT EXISTS users (
  user_id     TEXT PRIMARY KEY,
  phone_e164  TEXT NOT NULL UNIQUE,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Sessions: one row per user's main session (1:1)
CREATE TABLE IF NOT EXISTS user_sessions (
  user_id     TEXT PRIMARY KEY REFERENCES users(user_id),
  session_id  TEXT NOT NULL UNIQUE,
  created_at  INTEGER NOT NULL,
  updated_at  INTEGER NOT NULL
);

-- Invite codes (optional gatekeeper)
CREATE TABLE IF NOT EXISTS invite_codes (
  code        TEXT PRIMARY KEY,
  created_at  INTEGER NOT NULL,
  expires_at  INTEGER,
  used_at     INTEGER,
  used_by_user_id TEXT REFERENCES users(user_id)
);

-- Pending auth: unauthenticated phones (e.g. wrong code attempts)
CREATE TABLE IF NOT EXISTS pending_auth (
  phone_e164  TEXT PRIMARY KEY,
  invite_code_attempt TEXT,
  attempted_at INTEGER,
  created_at  INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone_e164);
CREATE INDEX IF NOT EXISTS idx_user_sessions_session ON user_sessions(session_id);
CREATE INDEX IF NOT EXISTS idx_invite_codes_used ON invite_codes(used_at);
`;

export const MIGRATIONS: string[] = [
  // Future: ALTER TABLE etc.
];
