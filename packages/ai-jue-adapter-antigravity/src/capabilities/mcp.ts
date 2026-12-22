import path from "path";
import type { ApplyScope, CapabilityMapping } from "ai-jue-core";
import { assertNoLiteralCredentials, mergedJsonFile } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

function nativeServers(value: { servers?: Record<string, unknown> }, applyScope: ApplyScope): { mcpServers: Record<string, unknown> } | undefined {
  const result: Record<string, unknown> = {};
  for (const [name, raw] of Object.entries(value.servers ?? {})) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const server = raw as Record<string, unknown>;
    const scope = server.scope ?? applyScope;
    if (scope !== applyScope) throw new Error(`Antigravity MCP server "${name}" scope "${scope}" does not match apply scope "${applyScope}".`);
    const { scope: _scope, ...withoutScope } = server;
    assertNoLiteralCredentials(withoutScope, `Antigravity MCP server "${name}"`);
    // Agy infers the transport and treats a redundant type as a strict validation error.
    if ((server.type === "http" && typeof server.url === "string") ||
        (server.type === "stdio" && typeof server.command === "string")) {
      delete withoutScope.type;
    }
    result[name] = withoutScope;
  }
  return Object.keys(result).length > 0 ? { mcpServers: result } : undefined;
}

export function mcp(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<{ servers?: Record<string, unknown> }> {
  return mergedJsonFile({
    filePath: (root) => path.join(componentRoot(root, kind, scope), "mcp_config.json"),
    toCanonical: (native) => {
      const servers = native?.mcpServers;
      if (!servers || typeof servers !== "object") return undefined;
      for (const [name, server] of Object.entries(servers)) assertNoLiteralCredentials(server, `Antigravity MCP server "${name}"`);
      return { servers };
    },
    toNative: (value) => nativeServers(value, scope),
  });
}
