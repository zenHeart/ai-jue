import path from "path";
import type { ApplyScope, CapabilityMapping } from "ai-jue-core";
import { assertNoLiteralCredentials, mergedJsonFile } from "ai-jue-core";
import { componentRoot, type AntigravityArtifactKind } from "./layout";

type Mcp = { servers?: Record<string, unknown> };

function nativeServers(value: Mcp, applyScope: ApplyScope): { mcpServers: Record<string, unknown> } | undefined {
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

export function mcp(kind: AntigravityArtifactKind, scope: "project" | "user"): CapabilityMapping<Mcp> {
  const mapping = mergedJsonFile<Mcp>({
    entryKey: "mcpServers",
    filePath: (root) => path.join(componentRoot(root, kind, scope), "mcp_config.json"),
    toCanonical: (native) => {
      const servers = native?.mcpServers;
      if (!servers || typeof servers !== "object") return undefined;
      return { servers };
    },
    toNative: (value) => nativeServers(value, scope),
  });
  return {
    read(root) {
      const value = mapping.read(root);
      for (const [name, server] of Object.entries(value?.servers ?? {})) {
        assertNoLiteralCredentials(server, `Antigravity MCP server "${name}"`);
      }
      return value;
    },
    write(root, value, target, artifactScope) {
      const changes = mapping.write(root, value, target, artifactScope);
      const names = Object.keys(value.servers ?? {});
      if (!names.length) return changes;
      // A previous apply may already have left a mixed entry, even when the plan is empty.
      const content = changes[0]?.content;
      const servers: Record<string, unknown> | undefined = typeof content === "string"
        ? JSON.parse(content).mcpServers
        : mapping.read(root)?.servers;
      for (const name of names) {
        const server = servers?.[name];
        if (server && typeof server === "object" && "url" in server &&
            ("command" in server || "args" in server || "env" in server)) {
          throw new Error(`Antigravity MCP server "${name}" combines url with command, args or env. Check the source and mcp_config.json or choose a different server name.`);
        }
      }
      return changes;
    },
  };
}
