import { scopedArtifactKind, writeCapabilities } from "ai-jue-core";
import type {
  ArtifactChange,
  CanonicalDocument,
  WriteContext as CoreWriteContext,
} from "ai-jue-core";
import { agents } from "./capabilities/agents";
import { commands } from "./capabilities/commands";
import { context } from "./capabilities/context";
import { hooks } from "./capabilities/hooks";
import { mcp } from "./capabilities/mcp";
import { skills } from "./capabilities/skills";
import { workspaceRoot } from "./capabilities/layout";

export type WriteContext = CoreWriteContext;

const TARGET = "openclaw";

async function writeCompatibleBundle(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const configuredAdapter = writeContext.toolsConfig?.bundleAdapter;
  if (
    configuredAdapter !== undefined &&
    (typeof configuredAdapter !== "string" || !configuredAdapter.trim())
  ) {
    const error = new Error(
      "OpenClaw tools.bundleAdapter must be a non-empty package name.",
    ) as Error & { exitCode?: number };
    error.exitCode = 2;
    throw error;
  }
  const writer = writeContext.artifactWriter;
  if (!writer) {
    throw new Error(
      "OpenClaw compatible-bundle requires a Host-provided Artifact writer. " +
        "Configure tools.openclaw.bundleAdapter and run through jue apply.",
    );
  }
  // Hooks are an OpenClaw target capability. The delegated provider writes
  // the portable bundle contents and never receives target-private hooks,
  // which keeps provider-specific hook layouts out of this strategy.
  const delegatedCanonical = { ...canonical, hooks: undefined };
  const delegatedChanges = await writer(delegatedCanonical, {
    artifactRoot: writeContext.artifactRoot,
    scope: writeContext.scope,
    artifactKind: "plugin",
    pluginManifest: writeContext.pluginManifest,
  });
  const changes = delegatedChanges.map((change) => ({ ...change, target: TARGET }));
  if (canonical.hooks && Object.keys(canonical.hooks).length > 0) {
    changes.push(...hooks().write(writeContext.artifactRoot, canonical.hooks, TARGET));
  }
  return changes;
}

async function writeWorkspace(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const root = workspaceRoot(writeContext.artifactRoot, writeContext.scope);
  let changes = writeCapabilities(
    writeContext.scope === "user"
      ? {
          skills: skills(),
          hooks: hooks(),
        }
      : {
          commands: commands(),
          agents: agents(),
          skills: skills(),
          hooks: hooks(),
          mcp: mcp(),
        },
    canonical as unknown as Record<string, unknown>,
    root,
    TARGET,
    writeContext.scope,
  );

  if (canonical.context?.global !== undefined) {
    changes.push(
      ...context().write(root, { global: canonical.context.global }, TARGET),
    );
  }

  if (writeContext.scope === "user") {
    changes = changes.map((change) => ({
      ...change,
      scope: "user",
      path: `.openclaw/workspace/${change.path}`,
    }));
  }
  return changes;
}

/**
 * Computes the `ArtifactChange[]` needed to make an OpenClaw workspace
 * or compatible bundle match `canonical`, without performing I/O itself.
 *
 * `compatible-bundle` does **not** invent a fourth directory dialect. It
 * composes the Host-provided Artifact writer selected by
 * `tools.openclaw.bundleAdapter`. The selected writer still produces a
 * layout that `openclaw plugins install` recognizes as Format: bundle.
 */
export async function write(
  canonical: CanonicalDocument,
  writeContext: WriteContext,
): Promise<ArtifactChange[]> {
  const kind = writeContext.artifactKind === "project" ? "workspace"
    : scopedArtifactKind(writeContext, "workspace") ?? "workspace";
  if (kind === "compatible-bundle" || kind === "plugin" || kind === "bundle") {
    return writeCompatibleBundle(canonical, writeContext);
  }
  if (kind === "workspace") {
    return writeWorkspace(canonical, writeContext);
  }
  throw new Error(
    `OpenClaw adapter does not support artifact kind "${kind}". Supported: workspace, compatible-bundle.`,
  );
}
