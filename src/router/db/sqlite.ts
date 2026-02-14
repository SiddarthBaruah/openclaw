/**
 * Router SQLite DB: users, user_sessions, invite_codes, pending_auth.
 * Uses Node built-in node:sqlite (sync API). DB path is always outside repo (state dir or env).
 */

import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { requireNodeSqlite } from "../../memory/sqlite.js";
import { CREATE_TABLES, ROUTER_SCHEMA_VERSION } from "../schema.js";
import { resolveRouterDbPath } from "../paths.js";
import type { UserMapping } from "../types.js";

type DatabaseSync = import("node:sqlite").DatabaseSync;

const SCHEMA_META_TABLE = "router_schema";
const SCHEMA_VERSION_KEY = "version";

export type RouterDbOptions = {
  dbPath?: string;
  env?: NodeJS.ProcessEnv;
};

function getDbPath(opts?: RouterDbOptions): string {
  if (opts?.dbPath) {
    return path.resolve(opts.dbPath);
  }
  return resolveRouterDbPath(opts?.env ?? process.env);
}

function openDb(dbPath: string): DatabaseSync {
  const { DatabaseSync } = requireNodeSqlite();
  const dir = path.dirname(dbPath);
  if (dir && dir !== ".") {
    fs.mkdirSync(dir, { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec(CREATE_TABLES);
  // Track schema version for future migrations.
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${SCHEMA_META_TABLE} (key TEXT PRIMARY KEY, value INTEGER);
    INSERT OR IGNORE INTO ${SCHEMA_META_TABLE} (key, value) VALUES ('${SCHEMA_VERSION_KEY}', ${ROUTER_SCHEMA_VERSION});
  `);
  return db;
}

export type InviteCodeRow = {
  code: string;
  created_at: number;
  expires_at: number | null;
  used_at: number | null;
  used_by_user_id: string | null;
};

export type RouterDb = {
  getUserIdByPhone(phoneE164: string): string | null;
  getOrCreateUser(phoneE164: string, agentId: string, ensureSessionsDir: (userId: string) => string): UserMapping;
  getSessionId(userId: string): string | null;
  getUserByPhone(phoneE164: string): UserMapping | null;
  createInviteCode(expiresAtMs?: number): string;
  validateInviteCode(code: string): boolean;
  useInviteCode(code: string, userId: string): void;
  listInviteCodes(): InviteCodeRow[];
  recordPendingAuth(phoneE164: string, codeAttempt?: string): void;
  close(): void;
};

export function openRouterDb(opts?: RouterDbOptions): RouterDb {
  const dbPath = getDbPath(opts);
  const db = openDb(dbPath);

  return {
    getUserIdByPhone(phoneE164: string): string | null {
      const row = db.prepare("SELECT user_id FROM users WHERE phone_e164 = ?").get(phoneE164) as { user_id: string } | undefined;
      return row?.user_id ?? null;
    },

    getOrCreateUser(phoneE164: string, agentId: string, ensureSessionsDir: (userId: string) => string): UserMapping {
      const existing = db.prepare("SELECT user_id, phone_e164, created_at, updated_at FROM users WHERE phone_e164 = ?").get(phoneE164) as {
        user_id: string;
        phone_e164: string;
        created_at: number;
        updated_at: number;
      } | undefined;
      if (existing) {
        const sessionRow = db.prepare("SELECT session_id FROM user_sessions WHERE user_id = ?").get(existing.user_id) as { session_id: string } | undefined;
        const sessionId = sessionRow?.session_id ?? `main_${existing.user_id}`;
        return {
          userId: existing.user_id,
          phoneE164: existing.phone_e164,
          sessionId,
          createdAt: existing.created_at,
          updatedAt: existing.updated_at,
        };
      }
      const userId = `wa_${phoneE164.replace(/\D/g, "")}_${randomUUID().slice(0, 8)}`;
      const now = Date.now();
      db.prepare("INSERT INTO users (user_id, phone_e164, created_at, updated_at) VALUES (?, ?, ?, ?)").run(userId, phoneE164, now, now);
      const sessionId = `main_${userId}`;
      db.prepare("INSERT INTO user_sessions (user_id, session_id, created_at, updated_at) VALUES (?, ?, ?, ?)").run(userId, sessionId, now, now);
      ensureSessionsDir(userId);
      return {
        userId,
        phoneE164,
        sessionId,
        createdAt: now,
        updatedAt: now,
      };
    },

    getSessionId(userId: string): string | null {
      const row = db.prepare("SELECT session_id FROM user_sessions WHERE user_id = ?").get(userId) as { session_id: string } | undefined;
      return row?.session_id ?? null;
    },

    getUserByPhone(phoneE164: string): UserMapping | null {
      const userRow = db.prepare("SELECT user_id, phone_e164, created_at, updated_at FROM users WHERE phone_e164 = ?").get(phoneE164) as {
        user_id: string;
        phone_e164: string;
        created_at: number;
        updated_at: number;
      } | undefined;
      if (!userRow) return null;
      const sessionRow = db.prepare("SELECT session_id FROM user_sessions WHERE user_id = ?").get(userRow.user_id) as { session_id: string } | undefined;
      return {
        userId: userRow.user_id,
        phoneE164: userRow.phone_e164,
        sessionId: sessionRow?.session_id ?? `main_${userRow.user_id}`,
        createdAt: userRow.created_at,
        updatedAt: userRow.updated_at,
      };
    },

    createInviteCode(expiresAtMs?: number): string {
      const code = randomUUID().slice(0, 8).toUpperCase().replace(/-/g, "");
      const now = Date.now();
      const expiresAt = expiresAtMs != null ? now + expiresAtMs : null;
      db.prepare("INSERT INTO invite_codes (code, created_at, expires_at, used_at, used_by_user_id) VALUES (?, ?, ?, NULL, NULL)").run(
        code,
        now,
        expiresAt,
      );
      return code;
    },

    validateInviteCode(code: string): boolean {
      const row = db.prepare("SELECT code, used_at, expires_at FROM invite_codes WHERE code = ?").get(code.trim()) as {
        code: string;
        used_at: number | null;
        expires_at: number | null;
      } | undefined;
      if (!row) return false;
      if (row.used_at != null) return false;
      if (row.expires_at != null && Date.now() > row.expires_at) return false;
      return true;
    },

    useInviteCode(code: string, userId: string): void {
      const now = Date.now();
      db.prepare("UPDATE invite_codes SET used_at = ?, used_by_user_id = ? WHERE code = ?").run(now, userId, code.trim());
    },

    listInviteCodes(): InviteCodeRow[] {
      const rows = db
        .prepare(
          "SELECT code, created_at, expires_at, used_at, used_by_user_id FROM invite_codes ORDER BY created_at DESC",
        )
        .all() as InviteCodeRow[];
      return rows;
    },

    recordPendingAuth(phoneE164: string, codeAttempt?: string): void {
      const now = Date.now();
      db.prepare(
        "INSERT INTO pending_auth (phone_e164, invite_code_attempt, attempted_at, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(phone_e164) DO UPDATE SET invite_code_attempt = ?, attempted_at = ?",
      ).run(phoneE164, codeAttempt ?? "", now, now, codeAttempt ?? "", now);
    },

    close(): void {
      db.close();
    },
  };
}
