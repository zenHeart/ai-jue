import type { AdapterMetadata } from "ai-jue-core";

/**
 * Resolve Artifact kind for `jue apply` with low cognitive load:
 * - Defaults match today's project/workspace behavior (zero surprise).
 * - Friendly aliases: `plugin` works across Claude/Codex/OpenClaw;
 *   `project`/`workspace` are interchangeable where unambiguous.
 * - Unsupported kinds fail before write with an actionable message.
 *
 * Contract: RFC-0002.
 */

export class UnsupportedArtifactKindError extends Error {
  readonly adapter: string;
  readonly requested: string;
  readonly supported: string[];
  readonly exitCode = 2;

  constructor(adapter: string, requested: string, supported: string[], detail?: string) {
    const supportedList = supported.join(", ");
    super(
      detail ??
        `Adapter "${adapter}" does not support artifact kind "${requested}". Supported: ${supportedList}.`,
    );
    this.name = "UnsupportedArtifactKindError";
    this.adapter = adapter;
    this.requested = requested;
    this.supported = supported;
  }
}

/** Short adapter id used in CLI / targets / tools keys. */
export function shortAdapterName(adapterName: string): string {
  return adapterName.startsWith("ai-jue-adapter-")
    ? adapterName.slice("ai-jue-adapter-".length)
    : adapterName;
}

/** Normalize legacy config aliases while metadata is being adopted. */
function normalizeAdapterKey(shortName: string): string {
  if (shortName === "claude-code" || shortName === "claude") return "claude";
  return shortName;
}

/** Config/tools key for a package name or canonical Adapter id. */
export function adapterConfigKey(adapterName: string, metadata?: AdapterMetadata): string {
  return metadata?.configKey ?? normalizeAdapterKey(shortAdapterName(adapterName));
}

function metadataKeys(adapterName: string, metadata?: AdapterMetadata): string[] {
  const short = shortAdapterName(adapterName);
  const legacyKey = normalizeAdapterKey(short);
  return [...new Set([
    metadata?.configKey,
    ...(metadata?.aliases ?? []),
    short,
    legacyKey,
    ...(legacyKey === "claude" ? ["claude-code"] : []),
    adapterName,
  ].filter((value): value is string => Boolean(value && value.trim())))];
}

export interface ResolveArtifactKindInput {
  /** Full package name or short id. */
  adapterName: string;
  /** Self-description supplied by the loaded Adapter when available. */
  metadata?: AdapterMetadata;
  /** CLI --artifact / --artifact-kind, if any. */
  cliArtifact?: string | null;
  /** Merged project config (may include targets). */
  config?: {
    targets?: Record<
      string,
      { artifact?: string; enabled?: boolean; scope?: ArtifactScope } | undefined
    >;
  } | null;
}

export type ArtifactScope = "project" | "local" | "user";
export type TargetSelection = {
  artifact?: string;
  enabled?: boolean;
  scope?: ArtifactScope;
  onUnsupported?: "error" | "skip";
};

/**
 * Resolve target-private selection without moving it into Canonical DSL.
 * The first configured alias is authoritative so `targets` remains one
 * conversion-environment input rather than a second merge layer.
 */
export function resolveTargetSelection(
  config: ResolveArtifactKindInput["config"],
  adapterName: string,
  metadata?: AdapterMetadata,
): TargetSelection | undefined {
  const targets = config?.targets;
  if (!targets) return undefined;

  for (const candidate of metadataKeys(adapterName, metadata)) {
    const selection = targets[candidate];
    if (selection) return selection;
  }
  return undefined;
}

export function isTargetEnabled(
  config: ResolveArtifactKindInput["config"],
  adapterName: string,
  metadata?: AdapterMetadata,
): boolean {
  return resolveTargetSelection(config, adapterName, metadata)?.enabled !== false;
}

/**
 * Resolve the Artifact kind for one adapter.
 * Order: CLI → targets.<adapter>.artifact → stable Adapter default.
 */
export function resolveArtifactKind(input: ResolveArtifactKindInput): string {
  const short = shortAdapterName(input.adapterName);
  const metadataArtifacts = input.metadata?.artifacts;
  // Legacy third-party Adapters may omit metadata. They retain a generic
  // project-only contract; target-specific defaults and aliases live solely
  // in each Adapter's metadata.
  const implemented = metadataArtifacts?.map(({ id }) => id) ?? ["project"];
  const aliases = metadataArtifacts
    ? Object.fromEntries(metadataArtifacts.flatMap((artifact) =>
      [artifact.id, ...(artifact.aliases ?? [])].map((alias) => [alias.toLowerCase(), artifact.id]),
    ))
    : { project: "project", auto: "project" };
  const defaultKind = input.metadata?.defaultArtifact ?? "project";

  const fromCli = normalizeRaw(input.cliArtifact);
  const targetSelection = resolveTargetSelection(input.config, input.adapterName, input.metadata);
  const fromTargets = normalizeRaw(targetSelection?.artifact);

  const raw = fromCli ?? fromTargets ?? "auto";
  const resolved =
    aliases?.[raw] ?? (raw === "auto" ? defaultKind : raw);

  if (!implemented.includes(resolved)) {
    throw new UnsupportedArtifactKindError(short, raw, implemented);
  }

  return resolved;
}

function normalizeRaw(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : undefined;
}

type PluginManifestIdentity = {
  name: string;
  version: string;
  description?: string;
  author?: { name: string; email?: string; url?: string };
  variables?: Record<string, unknown>;
};

const DEFAULT_MANIFEST_AUTHOR = { name: "ai-jue" };

function resolveExplicitAuthor(explicit: Record<string, unknown> | undefined) {
  const author = explicit?.author;
  if (typeof author === "string" && author.trim()) {
    return { name: author.trim() };
  }
  if (author && typeof author === "object" && typeof (author as { name?: unknown }).name === "string") {
    const value = author as { name: string; email?: unknown; url?: unknown };
    const name = value.name.trim();
    if (!name) return undefined;
    return {
      name,
      email: typeof value.email === "string" && value.email.trim() ? value.email.trim() : undefined,
      url: typeof value.url === "string" && value.url.trim() ? value.url.trim() : undefined,
    };
  }
  return undefined;
}

/**
 * Minimal plugin identity for Claude/Codex manifests when tools.* does not
 * supply one. Always includes `author` — `claude plugin validate --strict`
 * (RFC-0002's native confirmation path) reports a missing-author warning as
 * a failure, so a manifest without one can never pass native confirmation.
 */
export function resolvePluginManifest(
  config: Record<string, unknown> | null | undefined,
  adapterShort: string,
): PluginManifestIdentity | undefined {
  const tools = (config?.tools as Record<string, unknown> | undefined)?.[adapterShort] as
    | Record<string, unknown>
    | undefined;
  const explicit = tools?.pluginManifest as Record<string, unknown> | undefined;
  if (explicit && typeof explicit.name === "string" && explicit.name.trim()) {
    const variables =
      explicit.variables && typeof explicit.variables === "object" && !Array.isArray(explicit.variables)
        ? (explicit.variables as Record<string, unknown>)
        : undefined;
    return {
      name: explicit.name.trim(),
      version: typeof explicit.version === "string" && explicit.version.trim() ? explicit.version.trim() : "0.1.0",
      description: typeof explicit.description === "string" ? explicit.description : undefined,
      author: resolveExplicitAuthor(explicit) ?? DEFAULT_MANIFEST_AUTHOR,
      ...(variables ? { variables } : {}),
    };
  }

  const presets = config?.presets;
  const presetName =
    (Array.isArray(presets) && typeof presets[0] === "string" && presets[0]) ||
    (typeof config?.preset === "string" && config.preset) ||
    undefined;
  if (!presetName) {
    if (normalizeAdapterKey(adapterShort) === "codex") {
      return {
        name: "jue-plugin",
        version: "0.1.0",
        description: "Generated by ai-jue",
        author: DEFAULT_MANIFEST_AUTHOR,
      };
    }
    return undefined;
  }

  const name = String(presetName)
    .replace(/^jue-preset-/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "") || "jue-preset";

  return {
    name,
    version: "0.1.0",
    description: `Generated by ai-jue from preset ${presetName}`,
    author: DEFAULT_MANIFEST_AUTHOR,
  };
}

/**
 * Plugin identity for Artifacts that delegate to a shared writer
 * (`compatible-bundle` runs the Claude/Codex plugin writers, which emit
 * `.claude-plugin/plugin.json` under the same project root). The delegate's
 * own tool keys must win: when Claude and OpenClaw are applied to one
 * directory, both resolve the same manifest — otherwise each run re-writes
 * the other's identity and the Artifact can never be idempotent
 * (RFC-0002 acceptance criterion 6).
 */
export function resolveBundlePluginManifest(
  config: Record<string, unknown> | null | undefined,
  adapterShort: string,
): PluginManifestIdentity | undefined {
  return (
    resolvePluginManifest(config, "claude") ??
    resolvePluginManifest(config, "codex") ??
    resolvePluginManifest(config, adapterShort)
  );
}

function withoutVariables(
  identity: PluginManifestIdentity | undefined,
): PluginManifestIdentity | undefined {
  if (!identity) return undefined;
  const { variables: _variables, ...rest } = identity;
  return rest;
}

/**
 * Plugin identity for one apply/inspect write. Cursor identity and
 * `variables` only reach an explicit Cursor plugin or an OpenClaw
 * an explicit Cursor bundle provider. Claude/Codex paths never inherit them.
 */
export function resolveApplyPluginManifest(
  config: Record<string, unknown> | null | undefined,
  adapterShort: string,
  artifactKind: string,
  toolsConfig?: Record<string, unknown>,
): PluginManifestIdentity | undefined {
  if (!["plugin", "compatible-bundle", "skill-plugin"].includes(artifactKind)) {
    return undefined;
  }
  const key = normalizeAdapterKey(adapterShort);
  const provider =
    typeof toolsConfig?.bundleAdapter === "string"
      ? toolsConfig.bundleAdapter.trim().toLowerCase()
      : "";
  if (key === "antigravity") {
    return withoutVariables(resolvePluginManifest(config, key) ?? resolvePluginManifest({}, "codex"));
  }
  if (key === "cursor") {
    return resolvePluginManifest(config, "cursor");
  }
  if (key === "openclaw" && provider.endsWith("cursor")) {
    return resolvePluginManifest(config, "cursor") ?? resolvePluginManifest(config, "openclaw");
  }
  return withoutVariables(resolveBundlePluginManifest(config, adapterShort));
}
