import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { openRouterDb } from "../router/db/sqlite.js";
import type { InviteCodeRow } from "../router/db/sqlite.js";

describe("router invite CLI (DB layer)", () => {
  let tmpDir: string;
  let dbPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "router-cli-"));
    dbPath = path.join(tmpDir, "router.db");
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true });
    } catch {
      // ignore
    }
  });

  it("createInviteCode returns a code and listInviteCodes includes it", () => {
    const db = openRouterDb({ dbPath });
    const code = db.createInviteCode();
    expect(code).toMatch(/^[A-Z0-9]{8}$/);
    const list = db.listInviteCodes();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      code,
      created_at: expect.any(Number),
      expires_at: null,
      used_at: null,
      used_by_user_id: null,
    } as Partial<InviteCodeRow>);
    db.close();
  });

  it("createInviteCode with expiresAtMs sets expires_at", () => {
    const db = openRouterDb({ dbPath });
    const code = db.createInviteCode(60_000);
    const list = db.listInviteCodes();
    expect(list[0].expires_at).toBeGreaterThan(Date.now());
    expect(list[0].expires_at).toBeLessThanOrEqual(Date.now() + 65_000);
    db.close();
  });

  it("listInviteCodes returns rows ordered by created_at DESC", () => {
    const db = openRouterDb({ dbPath });
    db.createInviteCode();
    db.createInviteCode();
    const list = db.listInviteCodes();
    expect(list).toHaveLength(2);
    expect(list[0].created_at).toBeGreaterThanOrEqual(list[1].created_at);
    db.close();
  });
});
