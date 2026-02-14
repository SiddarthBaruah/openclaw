import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { extractInviteCodeFromMessage, runGatekeeper } from "./gatekeeper.js";
import type { RouterDb } from "./db/sqlite.js";
import type { RouterConfig } from "./types.js";

describe("extractInviteCodeFromMessage", () => {
  it("returns first alphanumeric token (4-32 chars)", () => {
    expect(extractInviteCodeFromMessage("ABC12345")).toBe("ABC12345");
    expect(extractInviteCodeFromMessage("CODE123\nrest")).toBe("CODE123");
    expect(extractInviteCodeFromMessage("  xYz9  ")).toBe("xYz9");
  });

  it("returns null for too short or invalid", () => {
    expect(extractInviteCodeFromMessage("ab")).toBeNull();
    expect(extractInviteCodeFromMessage("")).toBeNull();
    expect(extractInviteCodeFromMessage("hello world")).toBe("hello");
    expect(extractInviteCodeFromMessage("no!code")).toBeNull();
  });
});

describe("runGatekeeper", () => {
  const phoneE164 = "+15551234567";
  const agentId = "main";
  let tmpDir: string;
  const testEnv = (): NodeJS.ProcessEnv => ({ OPENCLAW_STATE_DIR: tmpDir });

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-gatekeeper-"));
  });
  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true });
    } catch {
      // ignore
    }
  });

  function mockDb(overrides: Partial<RouterDb> = {}): RouterDb {
    return {
      getUserByPhone: vi.fn().mockReturnValue(null),
      getOrCreateUser: vi.fn().mockImplementation((phone, aid, ensureDir) => {
        ensureDir("user_1");
        return {
          userId: "user_1",
          phoneE164: phone,
          sessionId: "main_user_1",
          createdAt: 1,
          updatedAt: 1,
        };
      }),
      validateInviteCode: vi.fn().mockReturnValue(false),
      useInviteCode: vi.fn(),
      recordPendingAuth: vi.fn(),
      getUserIdByPhone: vi.fn().mockReturnValue(null),
      getSessionId: vi.fn().mockReturnValue(null),
      createInviteCode: vi.fn().mockReturnValue("CODE123"),
      close: vi.fn(),
      ...overrides,
    };
  }

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows existing user without invite", () => {
    const db = mockDb({
      getUserByPhone: vi.fn().mockReturnValue({
        userId: "existing",
        phoneE164,
        sessionId: "main_existing",
        createdAt: 1,
        updatedAt: 1,
      }),
    });
    const config: RouterConfig = { enabled: true, inviteCodeRequired: true };
    const result = runGatekeeper(db, config, { phoneE164, messageBody: "hello", agentId }, testEnv());
    expect(result).toEqual({
      allowed: true,
      userId: "existing",
      sessionId: "main_existing",
      sessionStorePath: expect.any(String),
    });
  });

  it("allows new user when inviteCodeRequired is false", () => {
    const db = mockDb();
    const config: RouterConfig = { enabled: true, inviteCodeRequired: false };
    const result = runGatekeeper(db, config, { phoneE164, messageBody: "hi", agentId }, testEnv());
    expect(result.allowed).toBe(true);
    expect(db.getOrCreateUser).toHaveBeenCalled();
  });

  it("denies new user when inviteCodeRequired and no valid code", () => {
    const db = mockDb();
    const config: RouterConfig = { enabled: true, inviteCodeRequired: true };
    const result = runGatekeeper(db, config, { phoneE164, messageBody: "hello", agentId }, testEnv());
    expect(result).toMatchObject({ allowed: false, reason: "pending_invite" });
    expect(result.sendMessage).toBeDefined();
  });

  it("allows new user with valid invite code in message", () => {
    const db = mockDb({ validateInviteCode: vi.fn().mockReturnValue(true) });
    const config: RouterConfig = { enabled: true, inviteCodeRequired: true };
    const result = runGatekeeper(db, config, { phoneE164, messageBody: "MYCODE99", agentId }, testEnv());
    expect(result.allowed).toBe(true);
    expect(db.useInviteCode).toHaveBeenCalledWith("MYCODE99", expect.any(String));
  });
});
