/** Compare every native field except the selected named entry, without
 * assuming a particular Adapter's JSON layout. */
export function withoutSharedEntry(content: string, keys: readonly string[], selected: string): unknown {
  const document: unknown = JSON.parse(content);
  const record = (value: unknown): Record<string, unknown> => {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('Expected a JSON object in the shared consumer fixture');
    return value as Record<string, unknown>;
  };
  const entries = keys.reduce((parent, key) => record(parent[key]), record(document));
  if (!Object.prototype.hasOwnProperty.call(entries, selected))
    throw new Error('Missing selected entry in the shared consumer fixture');
  delete entries[selected];
  return document;
}
