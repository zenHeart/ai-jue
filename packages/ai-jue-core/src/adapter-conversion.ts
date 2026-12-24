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
  const matching = new Map<string, OwnedAdapterConversion>();
  const unavailable = new Set<string>();
  for (const entry of entries) {
    const c = entry.conversion;
    if (c.adapterPackage !== target.name || c.adapterId !== adapter.id) continue;
    if (c.adapterVersion !== target.version || c.scope !== context.scope || c.artifactKind !== context.artifactKind) {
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
    matching.set(c.type, entry);
  }
  if (!matching.size && !unavailable.size) return adapter;
  const capabilities = { ...adapter.capabilities };
  for (const type of unavailable) {
    if (!matching.has(type) && !capabilities[type as AdapterConversion['type']]) {
      capabilities[type as AdapterConversion['type']] = 'unsupported';
    }
  }
  for (const { conversion } of matching.values()) capabilities[conversion.type] = 'supported';
  const assertContext = (actual: ArtifactTargetContext) => {
    if (actual.scope !== context.scope || actual.artifactRoot !== context.artifactRoot ||
        actual.artifactKind !== context.artifactKind) throw new Error('Conversion context mismatch');
  };
  // Only the selected target context is passed to contribution functions.
  const conversionContext = () => ({
    artifactRoot: context.artifactRoot, scope: context.scope, artifactKind: context.artifactKind,
  });
  return {
    ...adapter, capabilities,
    async write(document, actual) {
      assertContext(actual);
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
      const changes = [...await adapter.write(remaining, actual)];
      const contributed: ArtifactChange[] = [];
      for (const { entry, value } of requested) {
        const plan = await entry.conversion.write(value, conversionContext());
        for (const change of plan) {
          if (change.target !== adapter.id || change.scope !== context.scope) {
            throw new Error('Conversion plan target or scope mismatch: ' + entry.owner);
          }
          contributed.push(change);
        }
      }
      return composeContributedArtifactChanges(context.artifactRoot, changes, contributed);
    },
    async read(actual) {
      assertContext(actual);
      const observed = await adapter.read(actual);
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
      assertContext(actual);
      const base = await adapter.confirm(results, actual);
      // The base Adapter has no proof that it natively consumed contributed capabilities.
      return matching.size && base.status === 'confirmed'
        ? { target: base.target, status: 'unconfirmed' }
        : base;
    },
  };
}
