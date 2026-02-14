import type { Command } from "commander";
import { loadConfig } from "../config/config.js";
import { parseDurationMs } from "./parse-duration.js";
import { defaultRuntime } from "../runtime.js";
import { renderTable } from "../terminal/table.js";
import { theme } from "../terminal/theme.js";
import { openRouterDb } from "../router/db/sqlite.js";
import { resolveRouterDbPath } from "../router/paths.js";

function resolveRouterDbPathFromConfig(): string {
  const cfg = loadConfig();
  const routerConfig = cfg.channels?.whatsapp?.router;
  const dbPath = routerConfig?.dbPath?.trim();
  if (dbPath) {
    return dbPath;
  }
  return resolveRouterDbPath(process.env);
}

export function registerRouterCli(program: Command) {
  const router = program
    .command("router")
    .description("Multi-user WhatsApp router (invite codes and user mapping)");

  const invite = router.command("invite").description("Invite code management");

  invite
    .command("create")
    .description("Create a new invite code (for gatekeeper when router.inviteCodeRequired is true)")
    .option("--expires <duration>", "Expiry from now (e.g. 24h, 7d). Omit for no expiry")
    .option("--db-path <path>", "Override router DB path (default: config or OPENCLAW_ROUTER_DB)")
    .action(async (opts: { expires?: string; dbPath?: string }) => {
      const dbPath = opts.dbPath?.trim() ?? resolveRouterDbPathFromConfig();
      const db = openRouterDb({ dbPath });
      try {
        let expiresAtMs: number | undefined;
        if (opts.expires?.trim()) {
          expiresAtMs = parseDurationMs(opts.expires.trim(), { defaultUnit: "h" });
        }
        const code = db.createInviteCode(expiresAtMs);
        defaultRuntime.log(theme.success("Created invite code:") + " " + theme.command(code));
        if (expiresAtMs != null) {
          const exp = new Date(Date.now() + expiresAtMs);
          defaultRuntime.log(theme.muted(`Expires: ${exp.toISOString()}`));
        }
      } finally {
        db.close();
      }
    });

  invite
    .command("list")
    .description("List invite codes (all: unused, used, expired)")
    .option("--json", "Output JSON", false)
    .option("--db-path <path>", "Override router DB path")
    .action(async (opts: { json?: boolean; dbPath?: string }) => {
      const dbPath = opts.dbPath?.trim() ?? resolveRouterDbPathFromConfig();
      const db = openRouterDb({ dbPath });
      try {
        const rows = db.listInviteCodes();
        if (opts.json) {
          defaultRuntime.log(
            JSON.stringify(
              rows.map((r) => ({
                code: r.code,
                created_at: r.created_at,
                expires_at: r.expires_at,
                used_at: r.used_at,
                used_by_user_id: r.used_by_user_id,
              })),
              null,
              2,
            ),
          );
          return;
        }
        if (rows.length === 0) {
          defaultRuntime.log(theme.muted("No invite codes yet. Use `openclaw router invite create` to add one."));
          return;
        }
        const now = Date.now();
        const tableWidth = Math.max(60, (process.stdout.columns ?? 120) - 1);
        defaultRuntime.log(theme.heading("Invite codes") + " " + theme.muted(`(${rows.length})`));
        defaultRuntime.log(
          renderTable({
            width: tableWidth,
            columns: [
              { key: "code", header: "Code", minWidth: 10 },
              { key: "status", header: "Status", minWidth: 8 },
              { key: "created", header: "Created", minWidth: 20 },
              { key: "expires", header: "Expires", minWidth: 18 },
              { key: "used_by", header: "Used by", minWidth: 12, flex: true },
            ],
            rows: rows.map((r) => {
              const used = r.used_at != null;
              const expired = r.expires_at != null && now > r.expires_at;
              const status = used ? "used" : expired ? "expired" : "valid";
              return {
                code: r.code,
                status,
                created: new Date(r.created_at).toISOString(),
                expires: r.expires_at != null ? new Date(r.expires_at).toISOString() : "—",
                used_by: r.used_by_user_id ?? "—",
              };
            }),
          }).trimEnd(),
        );
      } finally {
        db.close();
      }
    });
}
