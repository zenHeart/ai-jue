import type { CapabilityRef } from './capability-ref';
import type { CanonicalDocument } from './canonical-document';

/** Namespace form used by Extension-owned Capability types. */
export type ExtensionCapabilityType = `${string}/${string}`;

const NAME = '[a-z0-9][a-z0-9._-]*';
const EXTENSION_CAPABILITY_TYPE = new RegExp(`^${NAME}/${NAME}$`);

export interface CapabilitySchema<T = unknown> {
  parse(value: unknown): T;
}

export interface CapabilityLoadContext {
  name: string;
  ref: CapabilityRef;
  sourceDir: string;
}

export interface CapabilityRegistration<T = unknown> {
  type: ExtensionCapabilityType;
  /** Semantic registration version. Changes invalidate frozen locks. */
  version: string;
  schema: CapabilitySchema<T>;
  load(context: CapabilityLoadContext): Promise<T>;
  merge(left: T | undefined, right: T): T;
}

export interface CapabilityRegistrationIdentity {
  type: ExtensionCapabilityType;
  version: string;
  owner: string;
}

interface RegisteredCapability {
  registration: CapabilityRegistration;
  identity: CapabilityRegistrationIdentity;
}

/**
 * Immutable per-run registry. The Host builds it during bootstrap, then Core
 * and source loaders use the same snapshot for validation and merging.
 */
export class CapabilityRegistry {
  private readonly registrations: ReadonlyMap<string, RegisteredCapability>;

  constructor(entries: ReadonlyArray<{
    registration: CapabilityRegistration;
    owner: string;
  }> = []) {
    const map = new Map<string, RegisteredCapability>();
    for (const { registration, owner } of entries) {
      assertCapabilityRegistration(registration);
      if (!owner.trim()) throw new Error('Capability registration owner must be non-empty');
      const key = registration.type;
      if (map.has(key)) {
        const previous = map.get(key)!.identity.owner;
        throw new Error(
          `Capability type "${key}" is registered by both ${previous} and ${owner}`,
        );
      }
      // Capture the admitted metadata and callable slots, not the Extension's
      // mutable declaration. Bind receivers to preserve schema/handler semantics.
      const snapshot = Object.freeze({
        type: key,
        version: registration.version,
        schema: Object.freeze({ parse: registration.schema.parse.bind(registration.schema) }),
        load: registration.load.bind(registration),
        merge: registration.merge.bind(registration),
      });
      map.set(key, {
        registration: snapshot,
        identity: Object.freeze({ type: key, version: snapshot.version, owner }),
      });
    }
    this.registrations = map;
    Object.freeze(this);
  }

  get(type: string): CapabilityRegistration | undefined {
    return this.registrations.get(type)?.registration;
  }

  require(type: string): CapabilityRegistration {
    const registration = this.get(type);
    if (!registration) {
      throw new Error(`Capability type "${type}" is not registered by a trusted Extension`);
    }
    return registration;
  }

  identity(type: string): CapabilityRegistrationIdentity {
    const registered = this.registrations.get(type);
    if (!registered) {
      throw new Error(`Capability type "${type}" is not registered by a trusted Extension`);
    }
    return registered.identity;
  }

  parse(type: string, value: unknown): unknown {
    return this.require(type).schema.parse(value);
  }

  merge(type: string, left: unknown, right: unknown): unknown {
    return this.require(type).merge(left, right);
  }

  /** Validate and normalize Extension-owned values in a Canonical document. */
  validateDocument(document: CanonicalDocument): CanonicalDocument {
    if (!document.extensions) return document;
    const extensions: Record<string, Record<string, unknown>> = {};
    for (const [namespace, values] of Object.entries(document.extensions)) {
      if (!isSafeName(namespace) || !values || typeof values !== 'object' || Array.isArray(values)) {
        throw new Error(`Canonical extensions namespace "${namespace}" is invalid`);
      }
      const normalized: Record<string, unknown> = {};
      for (const [name, value] of Object.entries(values)) {
        if (!isSafeName(name)) {
          throw new Error(`Canonical Extension Capability name "${namespace}/${name}" is invalid`);
        }
        normalized[name] = this.parse(`${namespace}/${name}`, value);
      }
      extensions[namespace] = normalized;
    }
    return { ...document, extensions };
  }

  identities(): readonly CapabilityRegistrationIdentity[] {
    return [...this.registrations.values()].map(({ identity }) => ({ ...identity }));
  }
}

export function isSafeName(value: string): boolean {
  return new RegExp(`^${NAME}$`).test(value);
}

export function isExtensionCapabilityType(value: unknown): value is ExtensionCapabilityType {
  return typeof value === 'string' && EXTENSION_CAPABILITY_TYPE.test(value);
}

export function assertCapabilityRegistration(
  value: unknown,
): asserts value is CapabilityRegistration {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Capability registration must be an object');
  }
  const registration = value as Record<string, unknown>;
  if (!isExtensionCapabilityType(registration.type)) {
    throw new Error('Capability registration type must use namespace/name syntax');
  }
  if (typeof registration.version !== 'string' || !registration.version.trim()) {
    throw new Error(`Capability registration "${registration.type}" requires a version`);
  }
  if (!registration.schema || typeof registration.schema !== 'object' ||
      typeof (registration.schema as { parse?: unknown }).parse !== 'function') {
    throw new Error(`Capability registration "${registration.type}" requires schema.parse`);
  }
  if (typeof registration.load !== 'function') {
    throw new Error(`Capability registration "${registration.type}" requires load()`);
  }
  if (typeof registration.merge !== 'function') {
    throw new Error(`Capability registration "${registration.type}" requires merge()`);
  }
}
