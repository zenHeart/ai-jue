import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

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

/** Compare the entire isolated fixture, including its local receipts, without
 * placing file contents in assertion diagnostics. Never follow links. */
export function sharedFixtureDigest(root: string): string {
  const digest = createHash('sha256');
  function visit(directory: string): void {
    const entries = fs.readdirSync(directory, { withFileTypes: true })
      .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      const absolute = path.join(directory, entry.name);
      const relative = path.relative(root, absolute).split(path.sep).join('/');
      const mode = fs.lstatSync(absolute).mode & 0o777;
      if (entry.isDirectory()) {
        digest.update(JSON.stringify(['directory', relative, mode]));
        visit(absolute);
      } else if (entry.isFile()) {
        const bytes = createHash('sha256').update(fs.readFileSync(absolute)).digest('hex');
        digest.update(JSON.stringify(['file', relative, mode, bytes]));
      } else {
        throw new Error('Unexpected entry in the shared consumer fixture');
      }
    }
  }
  visit(root);
  return digest.digest('hex');
}
