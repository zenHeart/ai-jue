import fs from 'fs';
import path from 'path';

export type PackageManager = 'npm' | 'pnpm' | 'yarn';

/** Detect the project package manager using the existing lockfile priority. */
export function detectPackageManager(cwd: string = process.cwd()): PackageManager {
  if (fs.existsSync(path.join(cwd, 'pnpm-lock.yaml'))) return 'pnpm';
  if (fs.existsSync(path.join(cwd, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

/** Resolve the platform-specific executable used by spawnSync. */
export function packageManagerExecutable(
  packageManager: PackageManager,
  platform: NodeJS.Platform = process.platform,
): string {
  return platform === 'win32' ? `${packageManager}.cmd` : packageManager;
}

/** Build the shared spawn options, including the Windows cmd.exe boundary. */
export function packageManagerSpawnOptions(
  cwd: string = process.cwd(),
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform,
) {
  return {
    cwd,
    stdio: 'inherit' as const,
    env,
    ...(platform === 'win32' ? { shell: true } : {}),
  };
}

/** Validate npm package names before they reach a shell on Windows. */
export function assertSafePackageName(packageName: string): void {
  if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/.test(packageName)) {
    throw new Error(`Unsafe package name: ${packageName}`);
  }
}

/** Build the shared dev-dependency install command for Presets and Adapters. */
export function buildDevDependencyInstallArgs(
  packageManager: PackageManager,
  packageName: string,
  options: { ignoreScripts?: boolean } = {},
): string[] {
  assertSafePackageName(packageName);
  const args = packageManager === 'npm'
    ? ['install', '-D']
    : ['add', '-D'];
  if (options.ignoreScripts) args.push('--ignore-scripts');
  args.push(packageName);
  return args;
}
