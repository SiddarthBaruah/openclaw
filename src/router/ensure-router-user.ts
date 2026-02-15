/**
 * Ensure a user exists in the router DB when approved via pairing (e.g. WhatsApp).
 * So the gatekeeper will allow them without requiring an invite code.
 */

import type { RouterConfig } from "./types.js";
import { getOrCreateRouterDb } from "./router-db-singleton.js";
import { ensureRouterUserSessionsDir } from "./paths.js";
import { normalizeE164 } from "../utils.js";
import { DEFAULT_AGENT_ID } from "../routing/session-key.js";

export type EnsureRouterUserForPairingApprovalOptions = {
  routerConfig?: RouterConfig;
  env?: NodeJS.ProcessEnv;
};

/**
 * Create or ensure the user (by phone E.164) exists in the router DB.
 * No-op if router is disabled or config is missing. Call this after pairing approve for WhatsApp
 * so the user is allowed without sending an invite code.
 */
export function ensureRouterUserForPairingApproval(
  phoneOrId: string,
  options: EnsureRouterUserForPairingApprovalOptions = {},
): void {
  const { routerConfig, env = process.env } = options;
  if (!routerConfig?.enabled) {
    return;
  }
  const normalizedPhone = normalizeE164(phoneOrId) ?? phoneOrId.trim();
  if (!normalizedPhone) {
    return;
  }
  const db = getOrCreateRouterDb(routerConfig, env);
  const ensureDir = (userId: string) =>
    ensureRouterUserSessionsDir(userId, DEFAULT_AGENT_ID, env);
  db.getOrCreateUser(normalizedPhone, DEFAULT_AGENT_ID, ensureDir);
}
