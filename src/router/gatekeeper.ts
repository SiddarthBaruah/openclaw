/**
 * Router gatekeeper: invite code validation and "login" flow for new users.
 * When inviteCodeRequired is true, unknown phones must send a valid invite code to be allowed.
 */

import type { RouterConfig } from "./types.js";
import type { RouterDb } from "./db/sqlite.js";
import { ensureRouterUserSessionsDir } from "./paths.js";
import { normalizeE164 } from "../utils.js";
import { DEFAULT_AGENT_ID } from "../routing/session-key.js";

const DEFAULT_INVITE_PROMPT = "Send a valid invite code to start chatting.";
const INVALID_CODE_REPLY = "Invalid or expired invite code. Please try again or request a new code.";

export type GatekeeperInput = {
  phoneE164: string;
  messageBody: string;
  agentId?: string;
};

export type GatekeeperOutput =
  | { allowed: true; userId: string; sessionId: string; sessionStorePath: string }
  | { allowed: false; sendMessage?: string; reason: "pending_invite" | "invalid_code" | "not_found" };

/**
 * Check if message body looks like an invite code (e.g. single token, alphanumeric).
 */
export function extractInviteCodeFromMessage(body: string): string | null {
  const trimmed = (body ?? "").trim();
  if (!trimmed) return null;
  const firstLine = trimmed.split(/\r?\n/)[0]?.trim() ?? "";
  const token = firstLine.split(/\s+/)[0]?.trim() ?? "";
  if (token.length >= 4 && token.length <= 32 && /^[A-Za-z0-9_-]+$/.test(token)) {
    return token;
  }
  return null;
}

/**
 * Run gatekeeper: resolve user (existing or create with valid code), return allow + context or deny + optional reply.
 */
export function runGatekeeper(
  db: RouterDb,
  config: RouterConfig,
  input: GatekeeperInput,
  env?: NodeJS.ProcessEnv,
): GatekeeperOutput {
  const normalizedPhone = normalizeE164(input.phoneE164) ?? input.phoneE164;
  const agentId = input.agentId ?? DEFAULT_AGENT_ID;

  function ensureDir(userId: string): string {
    return ensureRouterUserSessionsDir(userId, agentId, env);
  }

  const existing = db.getUserByPhone(normalizedPhone);
  if (existing) {
    const sessionStorePath = ensureDir(existing.userId);
    return {
      allowed: true,
      userId: existing.userId,
      sessionId: existing.sessionId,
      sessionStorePath,
    };
  }

  const allowFrom = config.allowFrom ?? [];
  const preApproved = allowFrom.some((e) => normalizeE164(e) === normalizedPhone);
  if (preApproved || !config.inviteCodeRequired) {
    const created = db.getOrCreateUser(normalizedPhone, agentId, ensureDir);
    const sessionStorePath = ensureDir(created.userId);
    return {
      allowed: true,
      userId: created.userId,
      sessionId: created.sessionId,
      sessionStorePath,
    };
  }

  const codeCandidate = extractInviteCodeFromMessage(input.messageBody);
  if (codeCandidate && db.validateInviteCode(codeCandidate)) {
    const created = db.getOrCreateUser(normalizedPhone, agentId, ensureDir);
    db.useInviteCode(codeCandidate, created.userId);
    const sessionStorePath = ensureDir(created.userId);
    return {
      allowed: true,
      userId: created.userId,
      sessionId: created.sessionId,
      sessionStorePath,
    };
  }

  if (codeCandidate) {
    db.recordPendingAuth(normalizedPhone, codeCandidate);
    return { allowed: false, reason: "invalid_code", sendMessage: INVALID_CODE_REPLY };
  }

  return { allowed: false, reason: "pending_invite", sendMessage: DEFAULT_INVITE_PROMPT };
}
