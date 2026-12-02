/**
 * Canonical built-in Capability definitions. The singular `type` is used by
 * CapabilityRef; the plural `section` is used by CanonicalDocument and Adapter
 * capability matrices. Keeping both in one table prevents type, order and
 * document-key drift across Core and the CLI Host.
 */
export const BUILTIN_CAPABILITY_DEFINITIONS = [
  { type: 'rule', section: 'rules' },
  { type: 'command', section: 'commands' },
  { type: 'skill', section: 'skills' },
  { type: 'agent', section: 'agents' },
  { type: 'hook', section: 'hooks' },
  { type: 'mcp', section: 'mcp' },
] as const;

export type BuiltinCapabilityType = (typeof BUILTIN_CAPABILITY_DEFINITIONS)[number]['type'];
export type CanonicalCapabilityType = (typeof BUILTIN_CAPABILITY_DEFINITIONS)[number]['section'];

export const BUILTIN_CAPABILITY_TYPES: readonly BuiltinCapabilityType[] =
  BUILTIN_CAPABILITY_DEFINITIONS.map(({ type }) => type);

export const CANONICAL_CAPABILITY_TYPES: readonly CanonicalCapabilityType[] =
  BUILTIN_CAPABILITY_DEFINITIONS.map(({ section }) => section);

/** Top-level keys accepted by CanonicalDocument, in stable projection order. */
export const CANONICAL_DOCUMENT_KEYS = [
  'context',
  ...CANONICAL_CAPABILITY_TYPES,
  'extensions',
] as const;

export type CanonicalDocumentKey = (typeof CANONICAL_DOCUMENT_KEYS)[number];

export function isBuiltinCapabilityType(value: string): value is BuiltinCapabilityType {
  return (BUILTIN_CAPABILITY_TYPES as readonly string[]).includes(value);
}
