/**
 * Multi-user WhatsApp Router (core).
 * Maps phone numbers to users, segregates sessions by user (Option B), optional invite-code gatekeeper.
 */

export type { RouterConfig, UserMapping, GatekeeperResult, RoutedMessageContext } from "./types.js";
export type { RouterDb, RouterDbOptions, InviteCodeRow } from "./db/sqlite.js";
export { openRouterDb } from "./db/sqlite.js";
export { resolveRouterDbPath, resolveRouterUserSessionStorePath, ensureRouterUserSessionsDir } from "./paths.js";
export { runGatekeeper, extractInviteCodeFromMessage } from "./gatekeeper.js";
export type { GatekeeperInput, GatekeeperOutput } from "./gatekeeper.js";
export { handleRouterMessage } from "./core.js";
export type { RouterHandleInput, RouterHandleResult } from "./core.js";
export { CREATE_TABLES, ROUTER_SCHEMA_VERSION } from "./schema.js";
export { getOrCreateRouterDb } from "./router-db-singleton.js";
export {
  ensureRouterUserForPairingApproval,
  type EnsureRouterUserForPairingApprovalOptions,
} from "./ensure-router-user.js";
