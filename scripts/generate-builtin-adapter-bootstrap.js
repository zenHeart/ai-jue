const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const packageNames = [
  'ai-jue-adapter-claude',
  'ai-jue-adapter-codex',
  'ai-jue-adapter-hermes',
  'ai-jue-adapter-openclaw',
  'ai-jue-adapter-antigravity',
  'ai-jue-adapter-workbuddy',
];

function findPackageJson(entryPath) {
  let current = path.dirname(entryPath);
  while (true) {
    const candidate = path.join(current, 'package.json');
    if (fs.existsSync(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) throw new Error(`Cannot find package.json for ${entryPath}`);
    current = parent;
  }
}

const entries = packageNames.flatMap((packageName) => {
  const entryPath = require.resolve(packageName);
  const packageJson = JSON.parse(fs.readFileSync(findPackageJson(entryPath), 'utf8'));
  const extension = require(packageName).default;
  return extension.adapters.map(adapter => ({
    packageName: packageJson.name,
    inventoryId: adapter.metadata?.configKey ?? adapter.id,
    aliases: [...new Set([adapter.id, adapter.metadata?.configKey, ...(adapter.metadata?.aliases ?? [])].filter(Boolean))],
    discovery: adapter.metadata?.discovery ?? [],
    inventoryDiscovery: adapter.metadata?.inventoryDiscovery ?? adapter.metadata?.discovery ?? [],
    skillRoots: adapter.metadata?.skillRoots ? [adapter.metadata.skillRoots] : [],
  }));
});

const output = `/**
 * Generated from official Adapters for installation and read-only inventory
 * without executing project code. Keep it in sync with the built-in
 * Extension exports via adapter-discovery.test.ts.
 */
export interface BuiltinAdapterBootstrap {
  packageName: string;
  inventoryId: string;
  aliases: readonly string[];
  discovery: readonly string[];
  inventoryDiscovery: readonly string[];
  skillRoots: readonly NonNullable<import('ai-jue-core').AdapterMetadata['skillRoots']>[];
}

export const BUILTIN_ADAPTER_BOOTSTRAP: readonly BuiltinAdapterBootstrap[] = ${JSON.stringify(entries, null, 2)};
`;

fs.writeFileSync(
  path.join(root, 'packages/ai-jue/src/builtin-adapter-bootstrap.ts'),
  output,
);
