import fs from "fs";
import { isDeepStrictEqual } from "node:util";
import path from "path";
import { parse as parseToml, stringify as stringifyToml } from "@iarna/toml";
import { assertNoLiteralCredentials, computeMergedJsonKey, hashArtifactContent, mergedJsonFile } from "ai-jue-core";
import type { ApplyScope, ArtifactChange, CapabilityMapping } from "ai-jue-core";
import type { CodexArtifactKind } from "./layout";

export interface CanonicalMcp {
  servers: Record<string, any>;
}

function assertCodexMcpServers(servers: Record<string, unknown>): void {
  for (const [name, server] of Object.entries(servers)) {
    assertNoLiteralCredentials(server, `Codex MCP server "${name}"`);
  }
}

function toCanonicalMcp(native: any): CanonicalMcp {
  const servers: Record<string, any> =
    native.mcpServers && typeof native.mcpServers === "object" ? native.mcpServers : native;
  assertCodexMcpServers(servers);
  return { servers };
}

function toNativeMcp(canonical: CanonicalMcp): { mcpServers: Record<string, any> } | undefined {
  const projectScoped: Record<string, any> = {};
  for (const [name, server] of Object.entries(canonical.servers ?? {})) {
    // Enforce write-side credential interception before emitting `.mcp.json`.
    assertNoLiteralCredentials(server, `Codex MCP server "${name}"`);
    const scope = server.scope ?? "project";
    if (scope !== "project") {
      throw new Error(
        `Codex Plugin MCP server "${name}" uses scope "${scope}". ` +
          'Plugin Artifacts only support "project" scope; refusing to drop the server silently.',
      );
    }
    const { scope: _scope, ...rest } = server;
    projectScoped[name] = rest;
  }
  return Object.keys(projectScoped).length > 0 ? { mcpServers: projectScoped } : undefined;
}

/** Codex uses the inverse of Jue's disabled flag. Keep an omitted state implicit. */
function mapTomlState(name: string, server: unknown, target: "enabled" | "disabled"): unknown {
  if (!server || typeof server !== "object" || Array.isArray(server)) return server;
  const { enabled, disabled, ...rest } = server as Record<string, unknown>;
  if (enabled === undefined && disabled === undefined) return server;
  if (
    (enabled !== undefined && typeof enabled !== "boolean") ||
    (disabled !== undefined && typeof disabled !== "boolean") ||
    enabled === disabled
  ) {
    throw new Error(`Codex MCP server "${name}" requires boolean enabled and disabled flags with opposite values when both are set.`);
  }
  const active = enabled ?? !disabled;
  return { ...rest, [target]: target === "enabled" ? active : !active };
}

function readTomlMcp(root: string): CanonicalMcp | undefined {
  const filePath = path.join(root, ".codex", "config.toml");
  if (!fs.existsSync(filePath)) return undefined;
  const raw = fs.readFileSync(filePath, "utf8");
  let parsed: Record<string, unknown>;
  try {
    parsed = parseToml(raw) as Record<string, unknown>;
  } catch {
    return undefined;
  }
  const rawServers = parsed.mcp_servers;
  if (!rawServers || typeof rawServers !== "object" || Array.isArray(rawServers)) {
    return undefined;
  }
  const servers = rawServers as Record<string, unknown>;
  if (Object.keys(servers).length === 0) return undefined;
  assertCodexMcpServers(servers);
  for (const [name, server] of Object.entries(servers)) {
    servers[name] = mapTomlState(name, server, "disabled");
  }
  return { servers };
}

function toNativeUserMcp(canonical: CanonicalMcp): Record<string, unknown> {
  const servers: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(canonical.servers ?? {})) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const server = value as Record<string, unknown>;
    const scope = server.scope ?? "user";
    if (scope !== "user") {
      throw new Error(`Codex user MCP server "${name}" scope "${scope}" does not match apply scope "user".`);
    }
    const { scope: _scope, ...rest } = server;
    assertNoLiteralCredentials(rest, `Codex user MCP server "${name}"`);
    servers[name] = mapTomlState(name, rest, "enabled");
  }
  return servers;
}

/**
 * Codex MCP:
 * - project → TOML read remains available; writes stay an honest no-op.
 * - user → `~/.codex/config.toml` `[mcp_servers.*]`, preserving other tables.
 * - plugin → root `.mcp.json` (portable Bundle shape).
 */
export function mcp(
  artifactKind: CodexArtifactKind = "project",
  scope: ApplyScope = "project",
): CapabilityMapping<CanonicalMcp | Record<string, unknown>> {
  if (artifactKind === "plugin") {
    return mergedJsonFile<CanonicalMcp>({
      filePath: (root) => path.join(root, ".mcp.json"),
      toCanonical: toCanonicalMcp,
      toNative: toNativeMcp,
    });
  }

  return {
    read: readTomlMcp,
    write(root, value, target) {
      if (!value || typeof value !== "object") return [];
      const servers =
        "servers" in value
          ? value.servers && typeof value.servers === "object" && !Array.isArray(value.servers)
            ? (value as CanonicalMcp).servers
            : {}
          : (value as Record<string, unknown>);
      if (!servers || Object.keys(servers).length === 0) return [];
      assertCodexMcpServers(servers);
      if (scope !== "user") return [];

      const filePath = path.join(root, ".codex", "config.toml");
      const exists = fs.existsSync(filePath);
      const existingRaw = exists ? fs.readFileSync(filePath, "utf8") : undefined;
      let parsed: Record<string, unknown> = {};
      if (existingRaw !== undefined) {
        try {
          parsed = parseToml(existingRaw) as Record<string, unknown>;
        } catch {
          throw new Error("Existing Codex config.toml is invalid and cannot be merged");
        }
      }
      const merged = computeMergedJsonKey(parsed, "mcp_servers", toNativeUserMcp({ servers }), "entries");
      if (isDeepStrictEqual(parsed, merged)) return [];
      const finalRaw = stringifyToml(merged as Parameters<typeof stringifyToml>[0]);
      if (existingRaw !== undefined && existingRaw.trim() === finalRaw.trim()) return [];
      const change: ArtifactChange = {
        target,
        kind: exists ? "update" : "create",
        ownership: "full",
        scope: "user",
        path: ".codex/config.toml",
        beforeHash: exists ? hashArtifactContent(existingRaw as string) : null,
        afterHash: hashArtifactContent(finalRaw),
        content: finalRaw,
        risk: "low",
        requiresApproval: false,
        atomicState: "planned",
      };
      return [change];
    },
  };
}
