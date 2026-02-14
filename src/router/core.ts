/**
 * Router core: run gatekeeper and return routed context (userId, sessionStorePath) for dispatch.
 */

import type { RouterConfig } from "./types.js";
import type { RouterDb } from "./db/sqlite.js";
import { runGatekeeper } from "./gatekeeper.js";
import type { GatekeeperOutput } from "./gatekeeper.js";
import { DEFAULT_AGENT_ID } from "../routing/session-key.js";

export type RouterHandleInput = {
  phoneE164: string;
  messageBody: string;
  agentId?: string;
};

export type RouterHandleResult =
  | { ok: true; userId: string; sessionId: string; sessionStorePath: string }
  | { ok: false; sendMessage?: string };

/**
 * Handle an inbound DM: run gatekeeper and return either routed context or a message to send back.
 */
export function handleRouterMessage(
  db: RouterDb,
  config: RouterConfig,
  input: RouterHandleInput,
  env?: NodeJS.ProcessEnv,
): RouterHandleResult {
  const agentId = input.agentId ?? DEFAULT_AGENT_ID;
  const out: GatekeeperOutput = runGatekeeper(
    db,
    config,
    { phoneE164: input.phoneE164, messageBody: input.messageBody, agentId },
    env,
  );
  if (out.allowed) {
    return {
      ok: true,
      userId: out.userId,
      sessionId: out.sessionId,
      sessionStorePath: out.sessionStorePath,
    };
  }
  return {
    ok: false,
    sendMessage: out.sendMessage,
  };
}
