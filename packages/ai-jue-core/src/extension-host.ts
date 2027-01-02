import { assertSafeRelativePath } from './path-safety';
import type { ArtifactChange, ArtifactResult, Confirmation } from './artifact-change';
import type { CanonicalDocument } from './canonical-document';
import {
  assertCapabilityRegistration,
  isExtensionCapabilityType,
  type CapabilityRegistration,
  type ExtensionCapabilityType,
} from './capability-registry';
import {
  CANONICAL_CAPABILITY_TYPES,
  type CanonicalCapabilityType,
} from './capability-types';

export type { CanonicalCapabilityType } from './capability-types';

export type CapabilitySupportLevel = 'supported' | 'degraded' | 'unsupported';

export type ApplyScope = 'project' | 'user';

/** Legacy atomic support plus optional declarations for registered Extension types.
 * An omitted Extension type is unknown, not implicitly supported or unsupported.
 */
export type CapabilitySupport = Record<CanonicalCapabilityType, CapabilitySupportLevel> &
  Partial<Record<ExtensionCapabilityType, CapabilitySupportLevel>>;

/**
 * Target-facing Artifact kind metadata owned by an Adapter.
 * Aliases are CLI/configuration spellings and never enter Canonical DSL.
 */
export interface AdapterArtifactMetadata {
  id: string;
  aliases?: readonly string[];
}

/**
 * Minimal self-description consumed by host selection and Artifact resolution.
 */
export interface AdapterMetadata {
  aliases?: readonly string[];
  configKey?: string;
  artifacts: readonly AdapterArtifactMetadata[];
  defaultArtifact: string;
  discovery?: readonly string[];
  /** Optional markers for read-only inventory, independent of automatic apply selection. */
  inventoryDiscovery?: readonly string[];
  /** The project layout reads root AGENTS.md directly, including its unmanaged text. */
  readsProjectInstructions?: boolean;
  /** Whether the default project Artifact projects Canonical instructions. False explicitly opts out. */
  writesProjectInstructions?: boolean;
  /** Relative skill roots for metadata-only inventory. Categorized roots nest one extra level. */
  skillRoots?: Partial<Record<ApplyScope, string>> & { categorized?: boolean };
  /** Additional read-only inventory roots; never used for projection. */
  inventorySkillRoots?: readonly NonNullable<AdapterMetadata["skillRoots"]>[];
}

export interface ArtifactTargetContext {
  artifactRoot: string;
  scope: ApplyScope;
  artifactKind?: string;
}

export interface ReadContext extends ArtifactTargetContext {
  /**
   * Optional target-private output outbox supplied by the caller. Adapters
   * populate `tools.<target>` here so round-trips stay lossless while the
   * returned `CanonicalDocument` remains closed to context and Capabilities.
   */
  tools?: Record<string, Record<string, unknown>>;
}

/** Pin user operations before layout detection. A home may itself contain an unrelated plugin. */
export function scopedArtifactKind(
  { scope, artifactKind }: ArtifactTargetContext,
  nativeKind: 'project' | 'workspace',
): string | undefined {
  if (scope !== 'user') return artifactKind;
  if (artifactKind !== undefined && artifactKind !== nativeKind) {
    throw new Error(`User scope requires artifactKind "${nativeKind}", received "${artifactKind}"`);
  }
  return nativeKind;
}

/** Resolve an explicit read Artifact kind before Adapter auto-detection. */
export function resolveReadArtifactKind<T extends string>(
  requested: string | undefined,
  allowed: readonly T[],
  detect: () => T | undefined,
  fallback: T,
): T {
  if (requested === undefined) return detect() ?? fallback;
  if (!allowed.includes(requested as T)) {
    throw new Error(`Unsupported read artifactKind "${requested}"`);
  }
  return requested as T;
}

/** Merge target-private read values into the caller-owned outbox. */
export function mergeReadToolValues(
  context: ReadContext,
  target: string,
  values: Record<string, unknown>,
): void {
  if (!context.tools) return;
  const existing = context.tools[target];
  context.tools[target] = {
    ...(existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {}),
    ...values,
  };
}

export interface WriteContext extends ArtifactTargetContext {
  /** Request preservation of an existing whole file for this plan only. */
  keepFile?: (relative: string) => void;
  /** The caller explicitly permits skipping capabilities outside the selected scope. */
  skipUnsupported?: boolean;
  toolsConfig?: Record<string, unknown>;
  /**
   * Host-provided writer for an aggregate Artifact. Adapters may compose it
   * without importing another concrete Agent package.
   */
  artifactWriter?: (
    canonical: CanonicalDocument,
    context: WriteContext,
  ) => Promise<ArtifactChange[]>;
  pluginManifest?: {
    name: string;
    version: string;
    description?: string;
    author?: { name: string; email?: string; url?: string };
    variables?: Record<string, unknown>;
  };
  /** Target platform for adapter diagnostics; defaults to `process.platform`. */
  platform?: NodeJS.Platform;
}

export interface ConfirmContext extends ArtifactTargetContext {}

export interface Adapter {
  id: string;
  capabilities: CapabilitySupport;
  metadata?: AdapterMetadata;
  /** Apply roots this Adapter maps natively. Omitted means project-only. */
  supportedScopes?: readonly ApplyScope[];
  read(context: ReadContext): Promise<CanonicalDocument>;
  write(canonical: CanonicalDocument, context: WriteContext): Promise<ArtifactChange[]>;
  confirm(results: ArtifactResult[], context: ConfirmContext): Promise<Confirmation>;
}

/** Additive conversion for a namespaced capability on an existing Adapter.
 * Exact versions and one scope/artifact pair are deliberate initial constraints.
 * Conversion implementations return plans; they do not write target files.
 */
export interface AdapterConversion {
  type: ExtensionCapabilityType;
  capabilityVersion: string;
  adapterPackage: string;
  adapterVersion: string;
  adapterId: string;
  scope: ApplyScope;
  artifactKind: string;
  read(context: ArtifactTargetContext): Promise<unknown | undefined>;
  write(value: unknown, context: ArtifactTargetContext): Promise<ArtifactChange[]>;
}

export interface ExtensionDefinition {
  adapters: Adapter[];
  /** Capability types contributed by this trusted Extension. */
  capabilities?: readonly CapabilityRegistration[];
  /** Additive conversions use the same trusted Extension entry. */
  conversions?: readonly AdapterConversion[];
}

const CAPABILITY_SUPPORT_LEVELS = new Set<CapabilitySupportLevel>(['supported', 'degraded', 'unsupported']);
const ADAPTER_METHODS = ['read', 'write', 'confirm'] as const;
const APPLY_SCOPES = new Set<ApplyScope>(['project', 'user']);

function assertCapabilitySupport(value: unknown): asserts value is CapabilitySupport {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Adapter.capabilities must be an object');
  }
  const support = value as Record<string, unknown>;
  for (const capabilityType of CANONICAL_CAPABILITY_TYPES) {
    const level = support[capabilityType];
    if (typeof level !== 'string' || !CAPABILITY_SUPPORT_LEVELS.has(level as CapabilitySupportLevel)) {
      throw new Error(
        `Adapter.capabilities.${capabilityType} must be one of: ${[...CAPABILITY_SUPPORT_LEVELS].join(', ')}`,
      );
    }
  }
  for (const [type, level] of Object.entries(support)) {
    if (!isExtensionCapabilityType(type)) continue;
    if (typeof level !== 'string' || !CAPABILITY_SUPPORT_LEVELS.has(level as CapabilitySupportLevel)) {
      throw new Error(`Adapter.capabilities.${type} must be one of: ${[...CAPABILITY_SUPPORT_LEVELS].join(', ')}`);
    }
  }
}

function assertNonEmptyStringArray(value: unknown, field: string): void {
  if (
    value !== undefined &&
    (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string' || !entry.trim()))
  ) {
    throw new Error(`Adapter.metadata.${field} must contain non-empty strings`);
  }
}

function assertUniqueStringArray(value: unknown, field: string): void {
  assertNonEmptyStringArray(value, field);
  if (!Array.isArray(value)) return;
  const seen = new Set<string>();
  for (const entry of value) {
    const key = entry.toLowerCase();
    if (seen.has(key)) {
      throw new Error(`Adapter.metadata.${field} must not contain duplicates`);
    }
    seen.add(key);
  }
}

function assertAdapterMetadata(value: unknown): asserts value is AdapterMetadata {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Adapter.metadata must be an object');
  }
  const metadata = value as Record<string, unknown>;
  if (metadata.configKey !== undefined &&
      (typeof metadata.configKey !== 'string' || !metadata.configKey.trim())) {
    throw new Error('Adapter.metadata.configKey must be a non-empty string');
  }
  assertUniqueStringArray(metadata.aliases, 'aliases');
  assertNonEmptyStringArray(metadata.discovery, 'discovery');
  if (metadata.readsProjectInstructions !== undefined && typeof metadata.readsProjectInstructions !== 'boolean')
    throw new Error('Adapter.metadata.readsProjectInstructions must be boolean');
  if (metadata.writesProjectInstructions !== undefined && typeof metadata.writesProjectInstructions !== 'boolean')
    throw new Error('Adapter.metadata.writesProjectInstructions must be boolean');
  if (metadata.inventorySkillRoots !== undefined && !Array.isArray(metadata.inventorySkillRoots))
    throw new Error('Adapter.metadata.inventorySkillRoots must be an array');
  const inventoryRoots = (metadata.inventorySkillRoots ?? []) as unknown[];
  for (const roots of [...(metadata.skillRoots === undefined ? [] : [metadata.skillRoots]), ...inventoryRoots]) {
    if (!roots || typeof roots !== 'object' || Array.isArray(roots)) {
      throw new Error('Adapter.metadata.skillRoots must be an object');
    }
    for (const [key, value] of Object.entries(roots)) {
      if (key === 'categorized' && typeof value === 'boolean') continue;
      if (key !== 'project' && key !== 'user') throw new Error('Invalid Adapter.metadata.skillRoots field');
      assertSafeRelativePath(value, 'Adapter.metadata.skillRoots.' + key);
    }
  }
  if (!Array.isArray(metadata.artifacts) || metadata.artifacts.length === 0) {
    throw new Error('Adapter.metadata.artifacts must be a non-empty array');
  }
  if (typeof metadata.defaultArtifact !== 'string' || !metadata.defaultArtifact.trim()) {
    throw new Error('Adapter.metadata.defaultArtifact must be a non-empty string');
  }
  const ids = new Set<string>();
  const artifactNames = new Set<string>();
  for (const artifact of metadata.artifacts) {
    if (!artifact || typeof artifact !== 'object' || Array.isArray(artifact)) {
      throw new Error('Adapter.metadata.artifacts entries must be objects');
    }
    const entry = artifact as Record<string, unknown>;
    if (typeof entry.id !== 'string' || !entry.id.trim()) {
      throw new Error('Adapter.metadata.artifacts[].id must be a non-empty string');
    }
    const idKey = entry.id.toLowerCase();
    if (ids.has(idKey)) {
      throw new Error(`Adapter.metadata artifact id "${entry.id}" is declared more than once`);
    }
    if (artifactNames.has(idKey)) {
      throw new Error(`Adapter.metadata artifact id "${entry.id}" collides with another artifact name`);
    }
    ids.add(idKey);
    artifactNames.add(idKey);
    assertUniqueStringArray(entry.aliases, 'artifacts[].aliases');
    const aliases = Array.isArray(entry.aliases) ? entry.aliases as string[] : [];
    for (const alias of aliases) {
      const aliasKey = alias.toLowerCase();
      if (artifactNames.has(aliasKey)) {
        throw new Error(`Adapter.metadata artifact alias "${alias}" collides with another artifact name`);
      }
      artifactNames.add(aliasKey);
    }
  }
  if (!ids.has(metadata.defaultArtifact.toLowerCase())) {
    throw new Error(`Adapter.metadata.defaultArtifact "${metadata.defaultArtifact}" is not declared`);
  }
}

/**
 * Validates the Adapter contract's static shape: unique-checkable `id`,
 * a support level declared for every atomic Capability type, and `read`/
 * `write`/`confirm` present as functions. It does not invoke any of them.
 */
export function assertAdapter(value: unknown): asserts value is Adapter {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Adapter must be an object');
  }
  const adapter = value as Record<string, unknown>;
  if (typeof adapter.id !== 'string' || !adapter.id.trim()) {
    throw new Error('Adapter.id must be a non-empty string');
  }
  assertCapabilitySupport(adapter.capabilities);
  if (adapter.metadata !== undefined) assertAdapterMetadata(adapter.metadata);
  if (adapter.supportedScopes !== undefined) {
    if (!Array.isArray(adapter.supportedScopes) || adapter.supportedScopes.length === 0) {
      throw new Error('Adapter.supportedScopes must be a non-empty array of: project, user');
    }
    const seenScopes = new Set<string>();
    for (const scope of adapter.supportedScopes) {
      if (typeof scope !== 'string' || !APPLY_SCOPES.has(scope as ApplyScope)) {
        throw new Error('Adapter.supportedScopes entries must be one of: project, user');
      }
      if (seenScopes.has(scope)) {
        throw new Error('Adapter.supportedScopes must not contain duplicates');
      }
      seenScopes.add(scope);
    }
  }
  for (const method of ADAPTER_METHODS) {
    if (typeof adapter[method] !== 'function') {
      throw new Error(`Adapter.${method} must be a function`);
    }
  }
}

/**
 * Validates an Extension's default export: a non-empty `adapters` array of
 * well-formed Adapters with process-unique `id`s. Mirrors "`adapter.id` is
 * process-wide unique; conflicts fail" from the Extension API reference.
 */
export function assertExtensionDefinition(value: unknown): asserts value is ExtensionDefinition {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Extension default export must be an object with an `adapters` array');
  }
  const definition = value as Record<string, unknown>;
  if (!Array.isArray(definition.adapters)) {
    throw new Error('Extension.adapters must be an array');
  }
  const seenIds = new Set<string>();
  for (const adapter of definition.adapters) {
    assertAdapter(adapter);
    if (seenIds.has(adapter.id)) {
      throw new Error(`Adapter id "${adapter.id}" is declared more than once in this Extension`);
    }
    seenIds.add(adapter.id);
  }
  if (definition.capabilities !== undefined) {
    if (!Array.isArray(definition.capabilities)) {
      throw new Error('Extension.capabilities must be an array');
    }
    const seenTypes = new Set<string>();
    for (const capability of definition.capabilities) {
      assertCapabilityRegistration(capability);
      if (seenTypes.has(capability.type)) {
        throw new Error(`Capability type "${capability.type}" is declared more than once in this Extension`);
      }
      seenTypes.add(capability.type);
    }
  }
  if (definition.conversions !== undefined) {
    if (!Array.isArray(definition.conversions)) throw new Error('Extension.conversions must be an array');
    for (const conversion of definition.conversions) {
      if (!conversion || typeof conversion !== 'object' || !isExtensionCapabilityType(conversion.type)) {
        throw new Error('Extension conversion requires a namespaced capability type');
      }
      for (const field of ['capabilityVersion', 'adapterPackage', 'adapterVersion', 'adapterId', 'artifactKind']) {
        if (typeof conversion[field] !== 'string' || !conversion[field].trim()) {
          throw new Error('Extension conversion requires ' + field);
        }
      }
      if (!APPLY_SCOPES.has(conversion.scope) || typeof conversion.read !== 'function' ||
          typeof conversion.write !== 'function') {
        throw new Error('Extension conversion requires scope and bidirectional read/write methods');
      }
    }
  }
  if (definition.adapters.length === 0 && (!Array.isArray(definition.capabilities) || definition.capabilities.length === 0)
      && (!Array.isArray(definition.conversions) || definition.conversions.length === 0)) {
    throw new Error('Extension.adapters must be a non-empty array unless capabilities are declared or conversions are declared');
  }
}

/** Extension authors call this in their entry file's default export. */
export function defineExtension(definition: ExtensionDefinition): ExtensionDefinition {
  assertExtensionDefinition(definition);
  return definition;
}
