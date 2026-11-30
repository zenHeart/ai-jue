import fs from "fs";
import path from "path";
<<<<<<< HEAD
import { parse as parseToml } from "@iarna/toml";
import { assertNoLiteralCredentials, mergedJsonFile } from "ai-jue-core";
import type { CapabilityMapping } from "ai-jue-core";
=======
import { parse as parseToml, stringify as stringifyToml } from "@iarna/toml";
import { assertNoLiteralCredentials, hashArtifactContent, mergedJsonFile } from "ai-jue-core";
import type { ApplyScope, ArtifactChange, ArtifactScope, CapabilityMapping } from "ai-jue-core";
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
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

function toNativeMcp(canonical: CanonicalMcp, applyScope: ApplyScope): Record<string, any> {
  const scoped: Record<string, any> = {};
  for (const [name, server] of Object.entries(canonical.servers ?? {})) {
<<<<<<< HEAD
    // Enforce write-side credential interception before emitting `.mcp.json`.
    assertNoLiteralCredentials(server, `Codex MCP server "${name}"`);
    const scope = server.scope ?? "project";
    if (scope !== "project") {
=======
    const scope = server.scope ?? applyScope;
    if (scope !== "project" && scope !== "user") {
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
      throw new Error(
        `Codex MCP server "${name}" has unsupported scope "${scope}".`,
      );
    }
    if (scope !== applyScope) {
      throw new Error(
        `Codex MCP server "${name}" scope "${scope}" does not match apply scope "${applyScope}".`,
      );
    }
    const { scope: _scope, ...rest } = server;
    assertNoLiteralCredentials(rest, `Codex MCP server "${name}"`);
    scoped[name] = rest;
  }
  return scoped;
}

function readTomlConfig(root: string): { path: string; raw: string; parsed: Record<string, any> } | undefined {
  const configPath = path.join(root, ".codex", "config.toml");
  if (!fs.existsSync(configPath)) return undefined;
  const raw = fs.readFileSync(configPath, "utf8");
  try {
    return { path: configPath, raw, parsed: parseToml(raw) as Record<string, any> };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Existing Codex config.toml is invalid TOML: ${message}`);
  }
}

function tomlMcp(scope: ApplyScope): CapabilityMapping<CanonicalMcp> {
  return {
    read(root) {
      const config = readTomlConfig(root);
      const servers = config?.parsed.mcp_servers;
      if (!servers || typeof servers !== "object" || Array.isArray(servers)) return undefined;
      for (const [name, server] of Object.entries(servers)) {
        assertNoLiteralCredentials(server, `Codex MCP server "${name}"`);
      }
      return Object.keys(servers).length > 0 ? { servers } : undefined;
    },
    write(root, value, target, changeScope = scope) {
      const effectiveScope = assertApplyScope(changeScope);
      const servers = toNativeMcp(value, effectiveScope);
      if (Object.keys(servers).length === 0) return [];
      const existing = readTomlConfig(root);
      const merged = existing?.parsed ?? {};
      const existingServers =
        merged.mcp_servers && typeof merged.mcp_servers === "object" && !Array.isArray(merged.mcp_servers)
          ? merged.mcp_servers
          : {};
      const finalRaw = stringifyToml({
        ...merged,
        mcp_servers: { ...existingServers, ...servers },
      } as any);
      if (existing?.raw.trim() === finalRaw.trim()) return [];
      return [{
        target,
        kind: existing ? "update" : "create",
        ownership: "merged-keys",
        scope: effectiveScope,
        path: path.relative(root, existing?.path ?? path.join(root, ".codex", "config.toml")).split(path.sep).join("/"),
        beforeHash: existing ? hashArtifactContent(existing.raw) : null,
        afterHash: hashArtifactContent(finalRaw),
        content: finalRaw,
        risk: "low",
        requiresApproval: false,
        atomicState: "planned",
      } satisfies ArtifactChange];
    },
  };
}

function assertApplyScope(scope: ArtifactScope): ApplyScope {
  if (scope !== "project" && scope !== "user") {
    throw new Error(`Codex MCP does not support artifact scope "${scope}".`);
  }
  return scope;
}

/**
 * Codex MCP:
 * - project/user → TOML `[mcp_servers.*]` in `.codex/config.toml`
 * - plugin → root `.mcp.json` (same portable shape as Claude plugins / OpenClaw
 *   compatible bundles; RFC-0002)
 */
export function mcp(
  scope: ApplyScope = "project",
  artifactKind: CodexArtifactKind = "project",
): CapabilityMapping<CanonicalMcp | Record<string, unknown>> {
  if (artifactKind === "plugin") {
    return mergedJsonFile<CanonicalMcp>({
      filePath: (root) => path.join(root, ".mcp.json"),
      key: "mcpServers",
      toCanonical: (native) => toCanonicalMcp(native),
      toNative: (canonical) => toNativeMcp(canonical, assertApplyScope(scope)),
    });
  }
<<<<<<< HEAD

  return {
    read(root) {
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
      if (Object.keys(servers).length === 0) {
        return undefined;
      }
      assertCodexMcpServers(servers);
      return { servers };
    },
    write(_root, value, _target) {
      if (!value || typeof value !== "object") return [];
      const servers =
        "servers" in value
          ? value.servers && typeof value.servers === "object" && !Array.isArray(value.servers)
            ? (value as CanonicalMcp).servers
            : {}
          : (value as Record<string, unknown>);
      if (!servers || Object.keys(servers).length === 0) return [];
      // Validate each server object (never JSON.stringify) so env/headers/args checks run.
      assertCodexMcpServers(servers);
      // Project TOML write remains out of scope.
      return [];
    },
  };
=======
  return tomlMcp(scope);
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
}
