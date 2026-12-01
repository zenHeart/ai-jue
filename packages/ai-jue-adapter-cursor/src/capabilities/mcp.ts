import path from "path";
import type { ApplyScope, CapabilityMapping } from "ai-jue-core";
import { assertNoLiteralCredentials, mergedJsonFile } from "ai-jue-core";
import { componentRoot, type CursorArtifactKind } from "./layout";

function enrichStdioServer(server: Record<string, unknown>): Record<string, unknown> {
  const next = { ...server };
  if (typeof next.command === "string" && next.command.trim() && next.type === undefined) {
    next.type = "stdio";
  }
  return next;
}

function toNativeMcp(
  canonical: { servers?: Record<string, unknown> },
  applyScope: ApplyScope,
): { mcpServers: Record<string, unknown> } | undefined {
  const servers: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(canonical.servers ?? {})) {
    if (!value || typeof value !== "object" || Array.isArray(value)) continue;
    const server = value as Record<string, unknown>;
    const scope = server.scope ?? applyScope;
    if (scope !== "project" && scope !== "user") {
      throw new Error(`Cursor MCP server "${name}" has unsupported scope "${scope}".`);
    }
    if (scope !== applyScope) {
      throw new Error(
        `Cursor MCP server "${name}" scope "${scope}" does not match apply scope "${applyScope}".`,
      );
    }
    const { scope: _scope, ...withoutScope } = server;
    assertNoLiteralCredentials(withoutScope, `Cursor MCP server "${name}"`);
    const enriched = enrichStdioServer(withoutScope);
    if (typeof enriched.command === "string" || typeof enriched.url === "string") {
      servers[name] = enriched;
    }
  }
  return Object.keys(servers).length > 0 ? { mcpServers: servers } : undefined;
}

/** Project: `.cursor/mcp.json`; Plugin: root `mcp.json`. */
export function mcp(
  artifactKind: CursorArtifactKind,
  scope: ApplyScope = "project",
): CapabilityMapping<{ servers?: Record<string, unknown> }> {
  return mergedJsonFile<{ servers?: Record<string, unknown> }>({
    filePath: (root) =>
      scope === "user"
        ? path.join(root, ".cursor", "mcp.json")
        : artifactKind === "project"
        ? path.join(componentRoot(root, artifactKind), "mcp.json")
        : path.join(root, "mcp.json"),
    toCanonical: (native) => {
      const servers = (native as { mcpServers?: Record<string, unknown> }).mcpServers;
      if (!servers || Object.keys(servers).length === 0) return undefined;
      for (const [name, server] of Object.entries(servers)) {
        assertNoLiteralCredentials(server, `Cursor MCP server "${name}"`);
      }
      return { servers };
    },
    toNative: (canonical) => toNativeMcp(canonical, scope),
  });
}
