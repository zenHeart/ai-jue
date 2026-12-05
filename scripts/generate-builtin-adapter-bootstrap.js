const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const packageNames = [
  'ai-jue-adapter-claude',
  'ai-jue-adapter-codex',
  'ai-jue-adapter-cursor',
  'ai-jue-adapter-hermes',
  'ai-jue-adapter-openclaw',
  'ai-jue-adapter-antigravity',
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

const entries = packageNames.map((packageName) => {
  const entryPath = require.resolve(packageName);
  const packageJson = JSON.parse(fs.readFileSync(findPackageJson(entryPath), 'utf8'));
  const extension = require(packageName).default;
  const discovery = extension.adapters.flatMap((adapter) => adapter.metadata?.discovery ?? []);
  return { packageName: packageJson.name, discovery: [...new Set(discovery)] };
});

const output = `/**
 * Generated compatibility snapshot for footprint-based auto-install of missing
 * official Adapters. Runtime discovery uses Adapter metadata; this snapshot is
 * only read before a package exists. Keep it in sync with the built-in
 * Extension exports via adapter-discovery.test.ts.
 */
export interface BuiltinAdapterBootstrap {
  packageName: string;
  discovery: readonly string[];
}

export const BUILTIN_ADAPTER_BOOTSTRAP: readonly BuiltinAdapterBootstrap[] = ${JSON.stringify(entries, null, 2)};
`;

fs.writeFileSync(
  path.join(root, 'packages/ai-jue/src/builtin-adapter-bootstrap.ts'),
  output,
);
