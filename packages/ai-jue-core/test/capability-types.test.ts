import { describe, expect, it } from 'vitest';
import { CanonicalDocumentSchema } from '../src/canonical-document';
import { assertCapabilityRef } from '../src/capability-ref';
import {
  BUILTIN_CAPABILITY_DEFINITIONS,
  BUILTIN_CAPABILITY_TYPES,
  CANONICAL_CAPABILITY_TYPES,
  CANONICAL_DOCUMENT_KEYS,
  isBuiltinCapabilityType,
} from '../src/capability-types';

describe('built-in Capability definitions', () => {
  it('keeps CapabilityRef types and Canonical sections in one ordered table', () => {
    expect(BUILTIN_CAPABILITY_DEFINITIONS).toEqual([
      { type: 'rule', section: 'rules' },
      { type: 'command', section: 'commands' },
      { type: 'skill', section: 'skills' },
      { type: 'agent', section: 'agents' },
      { type: 'hook', section: 'hooks' },
      { type: 'mcp', section: 'mcp' },
    ]);
    expect(BUILTIN_CAPABILITY_TYPES).toEqual([
      'rule',
      'command',
      'skill',
      'agent',
      'hook',
      'mcp',
    ]);
    expect(CANONICAL_CAPABILITY_TYPES).toEqual([
      'rules',
      'commands',
      'skills',
      'agents',
      'hooks',
      'mcp',
    ]);
  });

  it('derives Canonical document keys from the same table', () => {
    expect(CANONICAL_DOCUMENT_KEYS).toEqual([
      'context',
      'rules',
      'commands',
      'skills',
      'agents',
      'hooks',
      'mcp',
      'extensions',
    ]);
    expect(Object.keys(CanonicalDocumentSchema.shape)).toEqual(CANONICAL_DOCUMENT_KEYS);
  });

  it('recognizes only registered built-in types', () => {
    for (const type of BUILTIN_CAPABILITY_TYPES) {
      expect(isBuiltinCapabilityType(type)).toBe(true);
      expect(() => assertCapabilityRef('fixture', {
        source: 'file:./fixture',
        type,
      })).not.toThrow();
    }
    expect(isBuiltinCapabilityType('cli')).toBe(false);
    expect(isBuiltinCapabilityType('acme/release')).toBe(false);
    expect(() => assertCapabilityRef('fixture', {
      source: 'file:./fixture',
      type: 'unknown',
    })).toThrow('unknown type');
  });
});
