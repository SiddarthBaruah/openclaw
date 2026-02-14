/**
 * Router paths: DB and per-user session store.
 * All paths are outside the repo (state dir or OPENCLAW_ROUTER_DB).
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { resolveStateDir } from "../config/paths.js";
import { resolveRequiredHomeDir } from "../infra/home-dir.js";
import { DEFAULT_AGENT_ID, normalizeAgentId } from "../routing/session-key.js";

const ROUTER_DIR = "router";
const ROUTER_DB_FILENAME = "router.db";
const USERS_DIR = "users";

function envHomedir(env: NodeJS.ProcessEnv): () => string {
  return () => resolveRequiredHomeDir(env, os.homedir);
}

/**
 * Resolve router SQLite DB path.
 * Uses OPENCLAW_ROUTER_DB if set, otherwise state dir / router / router.db.
 * Never stores data inside the repository.
 */
export function resolveRouterDbPath(
  env: NodeJS.ProcessEnv = process.env,
): string {
  const override = env.OPENCLAW_ROUTER_DB?.trim();
  if (override) {
    return path.resolve(override);
  }
  const stateDir = resolveStateDir(env, envHomedir(env));
  return path.join(stateDir, ROUTER_DIR, ROUTER_DB_FILENAME);
}

/**
 * Resolve the session store path for a router user (Option B namespacing).
 * Path: stateDir/agents/<agentId>/sessions/users/<userId>/sessions.json
 */
export function resolveRouterUserSessionStorePath(
  userId: string,
  agentId: string = DEFAULT_AGENT_ID,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const stateDir = resolveStateDir(env, envHomedir(env));
  const id = normalizeAgentId(agentId);
  const safeUserId = userId.replace(/[^a-zA-Z0-9._-]/g, "_");
  const userSessionsDir = path.join(stateDir, "agents", id, "sessions", USERS_DIR, safeUserId);
  return path.join(userSessionsDir, "sessions.json");
}

/**
 * Ensure directory for a router user's session store exists (and parent dirs).
 */
export function ensureRouterUserSessionsDir(
  userId: string,
  agentId: string = DEFAULT_AGENT_ID,
  env: NodeJS.ProcessEnv = process.env,
): string {
  const storePath = resolveRouterUserSessionStorePath(userId, agentId, env);
  const dir = path.dirname(storePath);
  fs.mkdirSync(dir, { recursive: true });
  return storePath;
}
