/**
 * Lazy singleton for router SQLite DB so the same connection is reused per process.
 * Keyed by resolved db path so config/env changes get a new connection.
 */

import path from "node:path";
import type { RouterDb } from "./db/sqlite.js";
import type { RouterConfig } from "./types.js";
import { resolveRouterDbPath } from "./paths.js";
import { openRouterDb } from "./db/sqlite.js";

let cachedDb: RouterDb | null = null;
let cachedDbPath: string | null = null;

/**
 * Return the router DB, opening it if needed. Reuses the same connection when dbPath matches.
 * Caller must not close the returned db when using this singleton.
 */
export function getOrCreateRouterDb(
  config: RouterConfig,
  env: NodeJS.ProcessEnv = process.env,
): RouterDb {
  const dbPath = config.dbPath?.trim() ? path.resolve(config.dbPath) : resolveRouterDbPath(env);
  if (cachedDb && cachedDbPath === dbPath) {
    return cachedDb;
  }
  if (cachedDb) {
    cachedDb.close();
    cachedDb = null;
    cachedDbPath = null;
  }
  cachedDb = openRouterDb({ dbPath, env });
  cachedDbPath = dbPath;
  return cachedDb;
}
