import { describe, it, expect, beforeEach, afterEach } from "vitest";
import path from "node:path";
import fs from "node:fs";
import os from "node:os";
import { resolveRouterDbPath, resolveRouterUserSessionStorePath, ensureRouterUserSessionsDir } from "./paths.js";

describe("router paths", () => {
  const origEnv = process.env;
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-paths-"));
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true });
    } catch {
      // ignore
    }
    process.env = { ...origEnv };
  });

  it("resolveRouterDbPath uses OPENCLAW_ROUTER_DB when set", () => {
    const custom = path.join(tmpDir, "custom.db");
    process.env.OPENCLAW_ROUTER_DB = custom;
    expect(resolveRouterDbPath(process.env)).toBe(path.resolve(custom));
  });

  it("resolveRouterDbPath uses state dir when OPENCLAW_ROUTER_DB unset", () => {
    delete process.env.OPENCLAW_ROUTER_DB;
    process.env.OPENCLAW_STATE_DIR = tmpDir;
    const dbPath = resolveRouterDbPath(process.env);
    expect(dbPath).toContain("router");
    expect(dbPath).toEndWith("router.db");
    expect(dbPath).toContain(tmpDir);
  });

  it("resolveRouterUserSessionStorePath places user under agents/.../sessions/users/", () => {
    process.env.OPENCLAW_STATE_DIR = tmpDir;
    const storePath = resolveRouterUserSessionStorePath("user_abc", "main", process.env);
    expect(storePath).toContain(path.join("agents", "main", "sessions", "users", "user_abc"));
    expect(storePath).toEndWith("sessions.json");
  });

  it("ensureRouterUserSessionsDir creates dir and returns store path", () => {
    process.env.OPENCLAW_STATE_DIR = tmpDir;
    const storePath = ensureRouterUserSessionsDir("user_xyz", "main", process.env);
    expect(fs.existsSync(path.dirname(storePath))).toBe(true);
    expect(storePath).toEndWith("sessions.json");
  });
});
