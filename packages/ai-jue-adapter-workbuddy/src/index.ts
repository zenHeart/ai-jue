import { existsSync } from "fs";
import path from "path";
import {
  assertCapabilityItemName, assertNoLiteralCredentials, defineExtension, directoryPerItem, extractManagedContent,
  flatMarkdownDirectory, managedMarkdownFile, mergedJsonFile, readCapabilities,
  toCanonicalDocument, writeCapabilities,
  type Adapter, type CanonicalDocument, type ReadContext, type WriteContext,
} from "ai-jue-core";
import { hooks } from "./hooks";

const target = "workbuddy";
const contextFile = managedMarkdownFile({
  filePath: (root) => path.join(root, ".codebuddy", "CODEBUDDY.md"),
});

function mappings({ scope, artifactKind }: ReadContext) {
  if (artifactKind && artifactKind !== "project") throw new Error(`Unsupported WorkBuddy artifact: ${artifactKind}`);
  const dir = (name: string) => (root: string) => path.join(root, ".workbuddy", name);
  const skills = directoryPerItem({
    dirPath: dir("skills"), mainFileName: "SKILL.md",
    bundleKeys: ["references", "scripts", "assets", "files"],
  });
  const mcp = mergedJsonFile<NonNullable<CanonicalDocument["mcp"]>>({
    filePath: (root) => scope === "user" ? path.join(root, ".workbuddy", "mcp.json") : path.join(root, ".mcp.json"),
    toCanonical: ({ mcpServers }) => {
      if (!mcpServers) return undefined;
      assertNoLiteralCredentials(mcpServers, "WorkBuddy MCP");
      return { servers: mcpServers };
    },
    toNative: ({ servers }) => {
      assertNoLiteralCredentials(servers, "WorkBuddy MCP");
      const mcpServers = Object.fromEntries(Object.entries(servers ?? {}).map(([name, server]) => {
        const { scope: declaredScope, ...native } = server;
        if (declaredScope && declaredScope !== scope) throw new Error(`WorkBuddy MCP scope mismatch for ${name}`);
        return [name, native];
      }));
      return { mcpServers };
    },
  });
  const common = { skills, mcp };
  if (scope === "user") return common;
  return {
    ...common, hooks,
    agents: flatMarkdownDirectory({ dirPath: dir("agents") }),
    commands: flatMarkdownDirectory({ dirPath: dir("commands"), fieldRenames: invocationFields }),
    rules: flatMarkdownDirectory({ dirPath: (root) => path.join(root, ".codebuddy", "rules"), fieldRenames: { globs: "paths" } }),
  };
}

const invocationFields = {
  allowedTools: "allowed-tools",
  disableModelInvocation: "disable-model-invocation",
  userInvocable: "user-invocable",
};

function assetsForWrite(canonical: CanonicalDocument, ctx: WriteContext) {
  const result = { ...canonical };
  if (ctx.scope === "user") {
    for (const key of Object.keys(canonical) as (keyof CanonicalDocument)[]) {
      if (key === "skills" || key === "mcp") continue;
      if (!ctx.skipUnsupported) {
        throw new Error(`WorkBuddy user scope supports skills and MCP only. Received ${key}. Use --skip-unsupported to omit project-only assets.`);
      }
      console.warn(`[ai-jue] WorkBuddy user scope: skipping ${key}`);
      delete result[key];
    }
  }
  for (const key of ["skills", "agents"] as const) {
    const assets = result[key];
    if (!assets) continue;
    const names = new Set<string>();
    result[key] = Object.fromEntries(Object.entries(assets).map(([id, asset]) => {
      const parts = key === "skills" ? id.split("/") : [id];
      if (parts.length > 2) throw new Error(`Invalid WorkBuddy asset name: ${id}`);
      parts.forEach(assertCapabilityItemName);
      const name = parts[parts.length - 1];
      if (names.has(name)) throw new Error(`Multiple source assets map to WorkBuddy ${key}/${name}`);
      names.add(name);
      const entry = { ...asset, name: asset.name || name, description: asset.description || name };
      if (key === "skills") {
        for (const [canonicalKey, nativeKey] of Object.entries(invocationFields)) {
          if (canonicalKey in entry) {
            entry[nativeKey] = entry[canonicalKey];
            delete entry[canonicalKey];
          }
        }
      }
      if (key === "agents" && ["sandbox_mode", "mcp_servers", "model_reasoning_effort"].some((field) => field in entry)) {
        throw new Error(`WorkBuddy agent "${id}" contains a source-specific execution setting`);
      }
      return [name, entry];
    }));
  }
  return result;
}

const adapter: Adapter = {
  id: target,
  metadata: {
    skillRoots: { project: ".workbuddy/skills", user: ".workbuddy/skills" },
    configKey: target, discovery: [".codebuddy", ".workbuddy"],
    artifacts: [{ id: "project", aliases: ["workspace"] }], defaultArtifact: "project",
  },
  capabilities: { rules: "supported", commands: "supported", skills: "supported", agents: "supported", hooks: "degraded", mcp: "degraded" },
  supportedScopes: ["project", "user"],
  async read(ctx) {
    const values = readCapabilities(mappings(ctx), ctx.artifactRoot);
    if (ctx.scope === "project") {
      const raw = contextFile.read(ctx.artifactRoot);
      if (raw) values.context = { global: extractManagedContent(raw) };
    }
    const canonical = toCanonicalDocument(values);
    for (const skill of Object.values(canonical.skills ?? {})) {
      for (const [canonicalKey, nativeKey] of Object.entries(invocationFields)) {
        if (nativeKey in skill) {
          skill[canonicalKey] = skill[nativeKey];
          delete skill[nativeKey];
        }
      }
    }
    return toCanonicalDocument(canonical);
  },
  async write(canonical, ctx) {
    const values = assetsForWrite(canonical, ctx);
    const changes = writeCapabilities(mappings(ctx), values, ctx.artifactRoot, target, ctx.scope);
    if (values.context?.global) {
      changes.push(...contextFile.write(ctx.artifactRoot, values.context.global, target, ctx.scope));
    }
    // The desktop user's skill library also contains independently installed packages.
    return ctx.scope === "user" ? changes.filter((change) => change.kind !== "delete") : changes;
  },
  async confirm(_results, ctx) {
    const isUser = ctx.scope === "user";
    const configPath = isUser ? path.join(".workbuddy", "mcp.json") : ".mcp.json";
    let evidence = "Invoke the converted asset in a fresh WorkBuddy task.";
    if (existsSync(path.join(ctx.artifactRoot, configPath))) {
      evidence = isUser
        ? "Restart WorkBuddy. In Custom Connectors, review, trust and enable the converted server, then invoke its tool in a new desktop task."
        : "Project .mcp.json serves the bundled CLI. For desktop tasks, apply with --scope user, restart WorkBuddy, then review and trust the server in Custom Connectors.";
    }
    return { target, status: "unconfirmed", evidence };
  },
};
export default defineExtension({ adapters: [adapter] });
