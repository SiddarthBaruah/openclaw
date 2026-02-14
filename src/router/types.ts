/**
 * Multi-user WhatsApp Router types.
 * Router maps phone numbers to users and segregates session/memory by user (Option B).
 */

export type RouterConfig = {
  /** Enable router mode (multi-user with per-user session isolation). */
  enabled: boolean;
  /** Require invite code before allowing new users to chat. */
  inviteCodeRequired: boolean;
  /** Override path for router SQLite DB. Default: state dir / router / router.db */
  dbPath?: string;
  /** Optional list of pre-approved E.164 numbers (bypass invite). */
  allowFrom?: string[];
};

export type UserMapping = {
  userId: string;
  phoneE164: string;
  sessionId: string;
  createdAt: number;
  updatedAt: number;
};

export type GatekeeperResult =
  | { allowed: true; userId: string; sessionId: string; sessionStorePath: string }
  | {
      allowed: false;
      reason: "pending_invite" | "invalid_code" | "not_found";
      sendMessage?: string;
    };

export type RoutedMessageContext = {
  phoneE164: string;
  userId: string;
  sessionId: string;
  sessionStorePath: string;
  agentId: string;
};
