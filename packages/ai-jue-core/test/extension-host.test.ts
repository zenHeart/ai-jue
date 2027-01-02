import { describe, expect, it } from 'vitest';
import { bindAdapterConversions } from '../src/adapter-conversion';
import { CapabilityRegistry } from '../src/capability-registry';
import type { AdapterConversion } from '../src/extension-host';
import {
  Adapter,
  CapabilitySupport,
  type CapabilitySupportLevel,
  assertAdapter,
  assertExtensionDefinition,
  defineExtension,
  mergeReadToolValues,
  resolveReadArtifactKind,
  scopedArtifactKind,
} from '../src/extension-host';

function fullSupport(level: CapabilitySupportLevel = 'supported'): CapabilitySupport {
  return { rules: level, commands: level, skills: level, agents: level, hooks: level, mcp: level };
}

function neutralAdapter(overrides: Partial<Adapter> = {}): Adapter {
  return {
    id: 'neutral-agent',
    capabilities: fullSupport(),
    read: async () => ({}),
    write: async () => [],
    confirm: async () => ({ target: 'neutral-agent', status: 'unconfirmed' }),
    ...overrides,
  };
}

describe('scopedArtifactKind', () => {
  it.each(['workspace', 'project'] as const)('pins the user %s layout before detection', kind => {
    const user = { scope: 'user', artifactRoot: 'home' } as const;
    expect(scopedArtifactKind(user, kind)).toBe(kind);
    expect(scopedArtifactKind({ ...user, artifactKind: kind }, kind)).toBe(kind);
    expect(() => scopedArtifactKind({ ...user, artifactKind: 'plugin' }, kind)).toThrow(/User scope/);
    const project = { scope: 'project', artifactRoot: 'fixture' } as const;
    expect(scopedArtifactKind(project, kind)).toBeUndefined();
    expect(scopedArtifactKind({ ...project, artifactKind: 'plugin' }, kind)).toBe('plugin');
  });
});

describe('assertAdapter', () => {
  it('accepts namespaced Extension support and rejects invalid levels', () => {
    expect(() => assertAdapter(neutralAdapter({
      capabilities: { ...fullSupport(), 'neutral/badge': 'unsupported' },
    }))).not.toThrow();
    expect(() => assertAdapter(neutralAdapter({
      capabilities: { ...fullSupport(), 'neutral/badge': 'maybe' as any },
    }))).toThrow('capabilities.neutral/badge');
  });

  it('accepts a well-formed Adapter', () => {
    expect(() => assertAdapter(neutralAdapter())).not.toThrow();
  });

  it('accepts project/user scope declarations', () => {
    expect(() =>
      assertAdapter(neutralAdapter({ supportedScopes: ['project', 'user'] })),
    ).not.toThrow();
  });

  it('accepts self-describing Artifact metadata', () => {
    expect(() => assertAdapter(neutralAdapter({
      metadata: {
        aliases: ['neutral'],
        configKey: 'neutral',
        defaultArtifact: 'project',
        artifacts: [
          { id: 'project', aliases: ['workspace', 'auto'] },
          { id: 'bundle', aliases: ['plugin'] },
        ],
        discovery: ['.neutral'],
      },
    }))).not.toThrow();
  });

  it('validates additional inventory-only roots independently of projection', () => {
    const metadata = {
      defaultArtifact: 'project',
      artifacts: [{ id: 'project' }],
      skillRoots: { project: '.neutral/skills' },
    };
    expect(() => assertAdapter(neutralAdapter({
      metadata: { ...metadata, inventorySkillRoots: [{ project: '.private/skills' }] },
    }))).not.toThrow();
    for (const invalid of ['../outside', '/absolute', 'C:\\outside']) {
      expect(() => assertAdapter(neutralAdapter({
        metadata: { ...metadata, inventorySkillRoots: [{ project: invalid }] },
      }))).toThrow();
    }
    expect(() => assertAdapter(neutralAdapter({
      metadata: { ...metadata, inventorySkillRoots: {} as any },
    }))).toThrow('inventorySkillRoots must be an array');
  });

  it('rejects metadata whose default Artifact is undeclared', () => {
    expect(() => assertAdapter(neutralAdapter({
      metadata: {
        defaultArtifact: 'missing',
        artifacts: [{ id: 'project' }],
      },
    }))).toThrow('defaultArtifact "missing" is not declared');
  });

  it('rejects ambiguous Artifact aliases', () => {
    expect(() => assertAdapter(neutralAdapter({
      metadata: {
        defaultArtifact: 'project',
        artifacts: [
          { id: 'project', aliases: ['shared'] },
          { id: 'bundle', aliases: ['SHARED'] },
        ],
      },
    }))).toThrow('collides with another artifact name');
    expect(() => assertAdapter(neutralAdapter({
      metadata: {
        defaultArtifact: 'project',
        artifacts: [
          { id: 'project', aliases: ['bundle'] },
          { id: 'bundle' },
        ],
      },
    }))).toThrow('collides with another artifact name');
  });

  it('rejects duplicate or unknown scope declarations', () => {
    expect(() =>
      assertAdapter(neutralAdapter({ supportedScopes: ['project', 'project'] })),
    ).toThrow('must not contain duplicates');
    expect(() =>
      assertAdapter(neutralAdapter({ supportedScopes: ['global'] as any })),
    ).toThrow('project, user');
  });

  it('rejects a missing id', () => {
    expect(() => assertAdapter(neutralAdapter({ id: '' }))).toThrow('non-empty string');
  });

  it('rejects capabilities missing an atomic Capability type', () => {
    const { mcp, ...incomplete } = fullSupport();
    expect(() =>
      assertAdapter(neutralAdapter({ capabilities: incomplete as CapabilitySupport })),
    ).toThrow('capabilities.mcp');
  });

  it('rejects an invalid support level', () => {
    expect(() =>
      assertAdapter(
        neutralAdapter({ capabilities: { ...fullSupport(), hooks: 'maybe' as any } }),
      ),
    ).toThrow('capabilities.hooks');
  });

  it.each(['read', 'write', 'confirm'] as const)('rejects a non-function %s', (method) => {
    expect(() => assertAdapter(neutralAdapter({ [method]: 'not-a-function' } as any))).toThrow(
      `Adapter.${method} must be a function`,
    );
  });
});

describe('assertExtensionDefinition / defineExtension', () => {
  it('accepts a single well-formed Adapter', () => {
    expect(() => assertExtensionDefinition({ adapters: [neutralAdapter()] })).not.toThrow();
    expect(defineExtension({ adapters: [neutralAdapter()] }).adapters).toHaveLength(1);
  });

  it('rejects an empty adapters array', () => {
    expect(() => assertExtensionDefinition({ adapters: [] })).toThrow('non-empty array');
  });

  it('accepts a capability-only Extension', () => {
    expect(() => assertExtensionDefinition({
      adapters: [],
      capabilities: [{
        type: 'demo/widget',
        version: '1.0.0',
        schema: { parse: (value: unknown) => value },
        load: async () => ({}),
        merge: (_left: unknown, right: unknown) => right,
      }],
    })).not.toThrow();
  });

  it('rejects duplicate adapter ids within one Extension', () => {
    expect(() =>
      assertExtensionDefinition({
        adapters: [neutralAdapter(), neutralAdapter()],
      }),
    ).toThrow('declared more than once');
  });

  it('rejects a non-object default export', () => {
    expect(() => assertExtensionDefinition('not-an-object')).toThrow('adapters` array');
  });
});

describe('ReadContext contract helpers', () => {
  it('lets an explicit artifactKind win without running detection', () => {
    let detected = false;
    const kind = resolveReadArtifactKind('plugin', ['project', 'plugin'] as const, () => {
      detected = true;
      return 'project';
    }, 'project');
    expect(kind).toBe('plugin');
    expect(detected).toBe(false);
  });

  it('rejects an unsupported explicit artifactKind before detection', () => {
    let detected = false;
    expect(() => resolveReadArtifactKind('bundle', ['project', 'plugin'] as const, () => {
      detected = true;
      return 'project';
    }, 'project')).toThrow('Unsupported read artifactKind "bundle"');
    expect(detected).toBe(false);
  });

  it('uses detection before the fallback when artifactKind is omitted', () => {
    expect(resolveReadArtifactKind(undefined, ['project', 'plugin'] as const, () => 'plugin', 'project'))
      .toBe('plugin');
    expect(resolveReadArtifactKind(undefined, ['project', 'plugin'] as const, () => undefined, 'project'))
      .toBe('project');
  });

  it('merges private read values while preserving sibling and unrelated target keys', () => {
    const context = {
      artifactRoot: '/tmp/read-contract',
      scope: 'project' as const,
      tools: {
        example: { existing: true },
        hermes: { cron: ['keep'] },
      },
    };
    mergeReadToolValues(context, 'example', { ignore: ['dist/'] });
    expect(context.tools).toEqual({
      example: { existing: true, ignore: ['dist/'] },
      hermes: { cron: ['keep'] },
    });
  });

  it('does not create an outbox when the caller omitted tools', () => {
    const context = { artifactRoot: '/tmp/read-contract', scope: 'project' as const };
    expect(() => mergeReadToolValues(context, 'example', { ignore: ['dist/'] })).not.toThrow();
    expect(context).not.toHaveProperty('tools');
  });
});

describe('additive Adapter conversions', () => {
  const context = { artifactRoot: '/fixture', scope: 'project', artifactKind: 'project' } as const;
  const target = { name: 'jue-neutral', version: '1.0.0' };
  const registry = new CapabilityRegistry([{ owner: 'jue-badge@1.0.0', registration: {
    type: 'neutral/badge', version: '1.0.0', schema: { parse: value => value },
    load: async () => 'badge', merge: (_, value) => value,
  } }]);
  const conversion: AdapterConversion = {
    type: 'neutral/badge', capabilityVersion: '1.0.0', adapterPackage: target.name,
    adapterVersion: target.version, adapterId: 'neutral-agent', scope: 'project',
    artifactKind: 'project', read: async () => 'badge', write: async () => [],
  };
  const bind = (patch: Partial<AdapterConversion> = {}, adapter = neutralAdapter()) =>
    bindAdapterConversions(adapter, target, context, [{ owner: 'jue-badge@1.0.0',
      conversion: { ...conversion, ...patch } }], registry);

  it('accepts a conversion-only Extension but rejects a one-way definition', () => {
    expect(() => assertExtensionDefinition({ adapters: [], conversions: [conversion] })).not.toThrow();
    expect(() => assertExtensionDefinition({ adapters: [], conversions: [{ ...conversion, read: undefined }] }))
      .toThrow('bidirectional');
  });

  it.each([{ adapterVersion: '2.0.0' }, { scope: 'user' as const }, { artifactKind: 'plugin' }])(
    'does not advertise support outside an exact match (%j)', patch => {
      expect(bind(patch).capabilities['neutral/badge']).toBe('unsupported');
    },
  );

  it('rejects unknown or incompatible Capability versions and duplicate providers', () => {
    expect(() => bind({ capabilityVersion: '2.0.0' })).toThrow('version mismatch');
    expect(() => bind({ type: 'unknown/thing' })).toThrow('not registered');
    expect(() => bindAdapterConversions(neutralAdapter(), target, context, [
      { conversion, owner: 'first' }, { conversion, owner: 'second' },
    ], registry)).toThrow('Conflicting conversion providers');
  });

  it('refuses to override a declared or observed native implementation', async () => {
    expect(() => bind({}, neutralAdapter({ capabilities: { ...fullSupport(), 'neutral/badge': 'supported' } })))
      .toThrow('cannot replace');
    const adapter = bind({}, neutralAdapter({ read: async () => ({ extensions: { neutral: { badge: 'native' } } }) }));
    await expect(adapter.read(context)).rejects.toThrow('overlaps existing Adapter read');
  });

  it('selects exact Adapter package versions and pins the chosen handlers for the run', async () => {
    const calls: string[] = [];
    const v1: AdapterConversion = { ...conversion,
      read: async () => 'v1', write: async () => { calls.push('v1'); return []; } };
    const v2: AdapterConversion = { ...conversion, adapterVersion: '2.0.0',
      read: async () => 'v2', write: async () => { calls.push('v2'); return []; } };
    const entries = [{ owner: 'first', conversion: v1 }, { owner: 'second', conversion: v2 }];
    const select = (version: string) =>
      bindAdapterConversions(neutralAdapter(), { ...target, version }, context, entries, registry);
    const first = select('1.0.0');
    const second = select('2.0.0');
    expect(select('3.0.0').capabilities['neutral/badge']).toBe('unsupported');
    expect(await first.read(context)).toEqual({ extensions: { neutral: { badge: 'v1' } } });
    v2.adapterVersion = '3.0.0';
    v2.capabilityVersion = '2.0.0';
    v2.read = async () => 'replacement';
    v2.write = async () => { calls.push('replacement'); return []; };
    expect(await second.read(context)).toEqual({ extensions: { neutral: { badge: 'v2' } } });
    const doc = { extensions: { neutral: { badge: 'value' } } };
    await first.write(doc, context);
    await second.write(doc, context);
    expect(calls).toEqual(['v1', 'v2']);
  });

  it('refuses a different target context before calling a conversion', async () => {
    await expect(bind().read({ ...context, artifactRoot: '/other' })).rejects.toThrow('context mismatch');
  });
});
