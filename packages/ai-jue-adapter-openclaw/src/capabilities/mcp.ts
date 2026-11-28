import fs from "fs";
import path from "path";
import { assertNoLiteralCredentials } from "ai-jue-core";
import type { CapabilityMapping } from "ai-jue-core";

/**
 * OpenClaw's MCP servers are global-only and live in `openclaw.json` (the
 * user-level config at `~/.openclaw/openclaw.json`), NOT in a
 * project-scoped file. Verified by reading the real
 * `~/.openclaw/openclaw.json` (`mcp.servers.<name>` with `command`,
 * `args`, `enabled`, `env`, ... — the same field set as Codex's TOML
 * `mcp_servers` table).
 *
 * For the JUE-302 Adapter, we accept `mcp.servers` as input and
 * round-trip it against the **fixture's** `openclaw.json` (per the
 * real shape; the path `openclaw.json` lives at the user home for
 * a real install but a fixture can keep one alongside the workspace
 * for testing). Native validation runs against that fixture's
 * `openclaw.json`. The `assertNoLiteralCredentials` security check
 * runs on read, matching Claude/Codex's precedent.
 *
 * Note: this is one of the documented "openclaw.json at user home"
 * realities that makes project-scoped MCP strictly unsupported; we
 * treat the fixture's copy as a stand-in for the global file so the
 * contract suite has a path to test against.
 */
function assertOpenClawMcpServers(servers: Record<string, unknown>): void {
  for (const [name, server] of Object.entries(servers)) {
    assertNoLiteralCredentials(server, `OpenClaw MCP server "${name}"`);
  }
}

export function mcp(): CapabilityMapping<Record<string, unknown>> {
  return {
    read(root) {
      const filePath = path.join(root, "openclaw.json");
      if (!fs.existsSync(filePath)) return undefined;
      const raw = fs.readFileSync(filePath, "utf8");
      let parsed: { mcp?: { servers?: Record<string, unknown> } };
      try {
        parsed = JSON.parse(raw);
      } catch {
        return undefined;
      }
      const servers = parsed.mcp?.servers;
      if (!servers) return undefined;
      assertOpenClawMcpServers(servers);
      // Return the full `mcp` shape (`{servers: ...}`), NOT just the
      // inner servers map. The Canonical schema requires
      // `mcp: z.object({servers: ...}).optional()` — returning the bare
      // map makes the schema normalize `mcp` to `{}` (silent data
      // loss). Discovered this real bug in the JUE-302 deep audit
      // when reading a large OpenClaw install that already has mcp.servers
      // produced `mcp: {}` even though the fixture's openclaw.json
      // contained four well-formed MCP servers.
      return { servers };
    },
    write(_root, value, _target) {
      if (!value || typeof value !== "object" || Object.keys(value).length === 0) return [];
      // Defensive: never let a literal credential in Canonical reach
      // disk. The real write path is documented as no-op (the
      // `openclaw.json` file lives at the user home, not the project
      // root; writing it from Jue would silently mutate the operator's
      // global config, which the JUE-302 honest-unsupported stance
      // refuses to do). The contract round-trip holds vacuously.
      // Validate each server object (never JSON.stringify) so env/headers/args checks run.
      const servers =
        "servers" in value
          ? value.servers && typeof value.servers === "object" && !Array.isArray(value.servers)
            ? (value.servers as Record<string, unknown>)
            : {}
          : value;
      assertOpenClawMcpServers(servers);
      return [];
    },
  };
}
