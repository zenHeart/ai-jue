import { describe, expect, it } from 'vitest';
import { Adapter, CapabilitySupport, assertAdapter, assertExtensionDefinition, defineExtension } from '../src/extension-host';

type CanonicalKey = keyof CapabilitySupport;

function fullSupport(level: CapabilitySupport[CanonicalKey] = 'supported'): CapabilitySupport {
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

describe('assertAdapter', () => {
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
