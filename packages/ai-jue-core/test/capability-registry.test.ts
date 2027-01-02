import { describe, expect, it } from 'vitest';
import { CapabilityRegistry, assertCapabilityRegistration } from '../src/capability-registry';

function registration(type = 'demo/widget') {
  return {
    type,
    version: '1.0.0',
    schema: { parse: (value: unknown) => ({ value }) },
    load: async () => ({ value: 1 }),
    merge: (left: any, right: any) => ({ value: left.value + right.value }),
  };
}

describe('CapabilityRegistry', () => {
  it('validates namespaced registrations and canonical values', () => {
    const registry = new CapabilityRegistry([{ registration: registration(), owner: 'demo@1.0.0' }]);
    const document = registry.validateDocument({ extensions: { demo: { widget: { value: 2 } } } });
    expect(document.extensions?.demo?.widget).toEqual({ value: { value: 2 } });
    expect(registry.identity('demo/widget')).toEqual({
      type: 'demo/widget',
      version: '1.0.0',
      owner: 'demo@1.0.0',
    });
  });

  it('captures registration identity and handlers independently of the original declaration', async () => {
    const value = registration();
    const registry = new CapabilityRegistry([{ registration: value, owner: 'demo@1.0.0' }]);
    value.version = '2.0.0';
    value.schema.parse = () => ({ value: 'replacement' });
    value.load = async () => ({ value: 99 });
    value.merge = () => ({ value: 99 });

    expect(registry.require('demo/widget').version).toBe('1.0.0');
    expect(registry.parse('demo/widget', 2)).toEqual({ value: 2 });
    expect(await registry.require('demo/widget').load({
      name: 'widget', ref: { source: 'file:widget', type: 'demo/widget' }, sourceDir: '/fixture',
    })).toEqual({ value: 1 });
    expect(registry.merge('demo/widget', { value: 2 }, { value: 3 })).toEqual({ value: 5 });
  });

  it('does not expose writable registry identity or handler slots', () => {
    const registry = new CapabilityRegistry([{ registration: registration(), owner: 'demo@1.0.0' }]);
    const identity = registry.identity('demo/widget');
    Reflect.set(identity, 'owner', 'replacement@2.0.0');
    Reflect.set(registry.require('demo/widget'), 'version', '2.0.0');
    Reflect.set(registry.require('demo/widget').schema, 'parse', () => 'replacement');

    expect(registry.identities()).toEqual([{ type: 'demo/widget', version: '1.0.0', owner: 'demo@1.0.0' }]);
    expect(registry.require('demo/widget').version).toBe('1.0.0');
    expect(registry.parse('demo/widget', 2)).toEqual({ value: 2 });
  });

  it('rejects duplicate registrations and unknown canonical values', () => {
    expect(() => new CapabilityRegistry([
      { registration: registration(), owner: 'one@1.0.0' },
      { registration: registration(), owner: 'two@1.0.0' },
    ])).toThrow('registered by both');
    const registry = new CapabilityRegistry();
    expect(() => registry.validateDocument({ extensions: { demo: { widget: 1 } } }))
      .toThrow('not registered');
  });

  it('uses the registration merge function and keeps the snapshot immutable', () => {
    const value = registration();
    const registry = new CapabilityRegistry([{ registration: value, owner: 'demo@1.0.0' }]);
    expect(registry.merge('demo/widget', { value: 2 }, { value: 3 })).toEqual({ value: 5 });
    expect(() => registry.require('missing/type')).toThrow('not registered');
    expect(registry.identities()).toEqual([{ type: 'demo/widget', version: '1.0.0', owner: 'demo@1.0.0' }]);
    expect(() => assertCapabilityRegistration({ type: 'unsafe type', version: '1', schema: {}, load() {}, merge() {} }))
      .toThrow('namespace/name');
  });
});
