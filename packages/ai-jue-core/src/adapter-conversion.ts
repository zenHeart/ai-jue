import type { Adapter, AdapterConversion, ArtifactTargetContext } from './extension-host';
import type { CapabilityRegistry } from './capability-registry';
import type { CanonicalDocument } from './canonical-document';
import type { ArtifactChange } from './artifact-change';
import { composeContributedArtifactChanges } from './artifact-ownership';

export interface OwnedAdapterConversion {
  conversion: AdapterConversion;
  owner: string;
}

/** Bind a single target context before planning. Never replace an existing
 * declared implementation or resolve duplicate providers by load order.
 */
export function bindAdapterConversions(
  adapter: Adapter,
  target: { name: string; version: string },
  context: ArtifactTargetContext,
  entries: readonly OwnedAdapterConversion[],
  registry: CapabilityRegistry,
): Adapter {
  // Pin the selected target, not the caller-owned mutable context object.
  const selected = {
    artifactRoot: context.artifactRoot, scope: context.scope, artifactKind: context.artifactKind,
  };
  const matching = new Map<string, OwnedAdapterConversion>();
  const unavailable = new Set<string>();
  for (const entry of entries) {
    const c = entry.conversion;
    if (c.adapterPackage !== target.name || c.adapterId !== adapter.id) continue;
    if (c.adapterVersion !== target.version || c.scope !== selected.scope || c.artifactKind !== selected.artifactKind) {
      unavailable.add(c.type);
      continue;
    }
    const registration = registry.identity(c.type);
    if (registration.version !== c.capabilityVersion) {
      throw new Error('Conversion capability version mismatch: ' + c.type + ' (' + entry.owner + ')');
    }
    if (matching.has(c.type)) throw new Error('Conflicting conversion providers: ' + c.type + ' (' + matching.get(c.type)!.owner + ', ' + entry.owner + ')');
    if (adapter.capabilities[c.type] === 'supported' || adapter.capabilities[c.type] === 'degraded') {
      throw new Error('Conversion cannot replace an existing Adapter implementation: ' + c.type);
    }
    // Pin the admitted version-specific implementation for the whole binding.
    // A provider may retain its declaration; replacing its callable slots later
    // must not change the handlers that passed the version and scope checks.
    const snapshot: AdapterConversion = Object.freeze({
      ...c, read: c.read.bind(c), write: c.write.bind(c),
    });
    matching.set(c.type, { owner: entry.owner, conversion: snapshot });
  }
  if (!matching.size && !unavailable.size) return adapter;
  const capabilities = { ...adapter.capabilities };
  for (const type of unavailable) {
    if (!matching.has(type) && !capabilities[type as AdapterConversion['type']]) {
      capabilities[type as AdapterConversion['type']] = 'unsupported';
    }
  }
  for (const { conversion } of matching.values()) capabilities[conversion.type] = 'supported';
  const operationContext = <T extends ArtifactTargetContext>(actual: T): T => {
    if (actual.scope !== selected.scope || actual.artifactRoot !== selected.artifactRoot ||
        actual.artifactKind !== selected.artifactKind) throw new Error('Conversion context mismatch');
    // Preserve operation-specific options and the caller's read outbox, while
    // keeping target fields independent of caller mutations across awaits.
    return { ...actual, ...selected };
  };
  // Each contribution receives an independent target-only snapshot.
  const conversionContext = () => ({ ...selected });
  return {
    ...adapter, capabilities,
    async write(document, actual) {
      const pinned = operationContext(actual);
      const extensions = Object.fromEntries(Object.entries(document.extensions ?? {}).map(
        ([namespace, values]) => [namespace, { ...values }],
      ));
      const requested: { entry: OwnedAdapterConversion; value: unknown }[] = [];
      for (const entry of matching.values()) {
        const [namespace, name] = entry.conversion.type.split('/');
        if (!Object.prototype.hasOwnProperty.call(extensions[namespace] ?? {}, name)) continue;
        requested.push({ entry, value: registry.parse(entry.conversion.type, extensions[namespace][name]) });
        delete extensions[namespace][name];
        if (!Object.keys(extensions[namespace]).length) delete extensions[namespace];
      }
      const remaining: CanonicalDocument = { ...document };
      if (Object.keys(extensions).length) remaining.extensions = extensions;
      else delete remaining.extensions;
      const changes = [...await adapter.write(remaining, pinned)];
      const contributed: ArtifactChange[] = [];
      for (const { entry, value } of requested) {
        const plan = await entry.conversion.write(value, conversionContext());
        for (const change of plan) {
          if (change.target !== adapter.id || change.scope !== selected.scope) {
            throw new Error('Conversion plan target or scope mismatch: ' + entry.owner);
          }
          contributed.push(change);
        }
      }
      return composeContributedArtifactChanges(selected.artifactRoot, changes, contributed);
    },
    async read(actual) {
      const pinned = operationContext(actual);
      const observed = await adapter.read(pinned);
      const extensions = Object.fromEntries(Object.entries(observed.extensions ?? {}).map(
        ([namespace, values]) => [namespace, { ...values }],
      ));
      for (const { conversion, owner } of matching.values()) {
        const [namespace, name] = conversion.type.split('/');
        if (Object.prototype.hasOwnProperty.call(extensions[namespace] ?? {}, name)) {
          throw new Error('Conversion overlaps existing Adapter read: ' + owner + ' ' + conversion.type);
        }
        const value = await conversion.read(conversionContext());
        if (value !== undefined) {
          if (!Object.prototype.hasOwnProperty.call(extensions, namespace)) {
            Object.defineProperty(extensions, namespace, { value: {}, writable: true, enumerable: true, configurable: true });
          }
          Object.defineProperty(extensions[namespace], name, { value: registry.parse(conversion.type, value),
            writable: true, enumerable: true, configurable: true });
        }
      }
      return Object.keys(extensions).length ? { ...observed, extensions } : observed;
    },
    // A Canonical readback is not an additional native confirmation.
    async confirm(results, actual) {
      const pinned = operationContext(actual);
      const base = await adapter.confirm(results, pinned);
      // The base Adapter has no proof that it natively consumed contributed capabilities.
      return matching.size && base.status === 'confirmed'
        ? { target: base.target, status: 'unconfirmed' }
        : base;
    },
  };
}
