const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
// This is a build-time composition, not a runtime project configuration or trust grant.
const manifestPath = path.resolve(process.argv[2] ?? path.join(__dirname, 'adapter-bootstrap-composition.json'));
const outputPath = path.resolve(process.argv[3] ?? path.join(root, 'packages/ai-jue/src/builtin-adapter-bootstrap.ts'));
if (process.argv.length !== 2 && process.argv.length !== 4) {
  throw new Error('Provide both a composition manifest and a separate output path, or neither.');
}
const { adapterPackages: packageNames, autoInstallPackages = [], defaultTargetPackages = packageNames } = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (!Array.isArray(packageNames) || packageNames.some(name =>
  typeof name !== 'string' || !/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(name)
) || new Set(packageNames).size !== packageNames.length) {
  throw new Error('Expected distinct Adapter package names in the build composition.');
}

// Discovery is descriptive; only an explicit distribution policy permits auto-install.
if (!Array.isArray(autoInstallPackages) || autoInstallPackages.some(name =>
  typeof name !== 'string' || !packageNames.includes(name)
) || new Set(autoInstallPackages).size !== autoInstallPackages.length) {
  throw new Error('Expected distinct auto-install package names from the build composition.');
}
const autoInstall = new Set(autoInstallPackages);
// Default targets are a distribution recommendation, not an installation or trust grant.
if (!Array.isArray(defaultTargetPackages) || defaultTargetPackages.some(name =>
  typeof name !== 'string' || !packageNames.includes(name)
) || new Set(defaultTargetPackages).size !== defaultTargetPackages.length) {
  throw new Error('Expected distinct default target package names from the build composition.');
}
const defaultTargets = new Set(defaultTargetPackages);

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
  const entryPath = require.resolve(packageName, { paths: [path.dirname(manifestPath)] });
  const packageJson = JSON.parse(fs.readFileSync(findPackageJson(entryPath), 'utf8'));
  if (packageJson.name !== packageName) throw new Error('Adapter package identity mismatch: ' + packageName);
  const extension = require(entryPath).default;
  if (!Array.isArray(extension?.adapters)) throw new Error('Missing Adapter contributions: ' + packageName);
  return extension.adapters.map(adapter => ({
    packageName: packageJson.name,
    autoInstall: autoInstall.has(packageJson.name),
    defaultTarget: defaultTargets.has(packageJson.name),
    inventoryId: adapter.metadata?.configKey ?? adapter.id,
    aliases: [...new Set([adapter.id, adapter.metadata?.configKey, ...(adapter.metadata?.aliases ?? [])].filter(Boolean))],
    discovery: adapter.metadata?.discovery ?? [],
    inventoryDiscovery: adapter.metadata?.inventoryDiscovery ?? adapter.metadata?.discovery ?? [],
    skillRoots: adapter.metadata?.skillRoots ? [adapter.metadata.skillRoots] : [],
        ...(adapter.metadata?.inventorySkillRoots?.length ? { inventorySkillRoots: adapter.metadata.inventorySkillRoots } : {}),
  }));
});

const output = `/**
 * Generated from a build composition for installation policy and read-only inventory
 * without executing project code. Keep it in sync with the built-in
 * Extension exports via adapter-discovery.test.ts.
 */
export interface BuiltinAdapterBootstrap {
  packageName: string;
  autoInstall: boolean;
  defaultTarget?: boolean;
  inventoryId: string;
  aliases: readonly string[];
  discovery: readonly string[];
  inventoryDiscovery: readonly string[];
  skillRoots: readonly NonNullable<import('ai-jue-core').AdapterMetadata['skillRoots']>[];
  inventorySkillRoots?: readonly NonNullable<import('ai-jue-core').AdapterMetadata['skillRoots']>[];
}

export const BUILTIN_ADAPTER_BOOTSTRAP: readonly BuiltinAdapterBootstrap[] = ${JSON.stringify(entries, null, 2)};
`;

fs.writeFileSync(
  outputPath,
  output,
);
