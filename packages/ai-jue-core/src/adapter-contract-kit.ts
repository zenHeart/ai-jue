import { spawnSync } from "node:child_process";
import { resolvePathWithinRoot } from "./path-safety";
import { sharedFixtureDigest, withoutSharedEntry } from './shared-consumer-evidence';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { ExpectStatic, SuiteAPI, TestAPI } from 'vitest';
import { applyChangesOrThrow } from './core-executor';
import type { CanonicalDocument } from './canonical-document';
import type { ArtifactChange } from './artifact-change';
import type { ApplyScope } from './extension-host';

export interface AdapterReadContext {
  artifactRoot: string;
  scope: ApplyScope;
  [key: string]: unknown;
}

export interface AdapterWriteContext {
  artifactRoot: string;
  scope: ApplyScope;
  [key: string]: unknown;
}

export interface AdapterUnderTest {
  /** Short label used in test names, e.g. "claude-code". */
  target: string;
  read(context: AdapterReadContext): Promise<CanonicalDocument>;
  write(canonical: CanonicalDocument, context: AdapterWriteContext): Promise<ArtifactChange[]>;
}

export interface NativeFixtureCase {
  /** Test-name label, e.g. "project" or "plugin". */
  name: string;
  /** Path to a read-only native fixture directory. */
  root: string;
  readContext?: Record<string, unknown>;
  writeContext?: Record<string, unknown>;
  /** Runs before write() targets the fresh temp root, e.g. to pre-create a layout marker directory. */
  setupTempRoot?: (tempRoot: string) => void;
  /** Optional real native confirmation for this Artifact kind, e.g. `execFileSync('claude', ['plugin', 'validate', root, '--strict'])`. Throws on failure. */
  confirmNatively?: (root: string) => void | Promise<void>;
  /** Explicit allowance for native CLIs that can exceed Vitest's default timeout. */
  nativeConfirmationTimeoutMs?: number;
}

export interface UnmanagedFieldCase {
  /** Test-name label. */
  name: string;
  relativePath: string;
  seedContent: string | Buffer;
  assertPreserved: (finalContent: string) => void;
}

export interface SecurityRejectionCase {
  /** Test-name label. */
  name: string;
  root: string;
  readContext?: Record<string, unknown>;
  /** Substring expected in read()'s rejection message. */
  expectedErrorSubstring: string;
}

export interface AdapterContractSuiteOptions {
  /** Test-runner functions supplied by the caller's Vitest ESM context. */
  testApi: {
    describe: SuiteAPI;
    expect: ExpectStatic;
    it: TestAPI;
  };
  adapter: AdapterUnderTest;
  /** A pre-normalized synthetic Canonical fixture (mirrored content/prompt, explicit hook `type`, etc. — the shape read() always produces). */
  syntheticCanonical: CanonicalDocument;
  nativeFixtures: NativeFixtureCase[];
  unmanagedFieldCases?: UnmanagedFieldCase[];
  securityRejectionCases?: SecurityRejectionCase[];
}

/** Keep generated files available until the Adapter and any native confirmation settle. */
function withTempRoot(run: (root: string) => Promise<void>) {
  return async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-contract-'));
    try {
      await run(root);
    } finally {
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 });
    }
  };
}

/**
 * Registers the six categories of Adapter contract test the Delivery Plan
 * requires of every target Agent (JUE-202): the two equivalence contracts,
 * idempotency, unmanaged-field preservation, sensitive-reference rejection,
 * and per-Artifact-kind native confirmation. An Adapter's own test suite
 * calls this with its `read`/`write` and fixtures instead of re-deriving the
 * same round-trip assertions by hand.
 */
export function defineAdapterContractSuite(options: AdapterContractSuiteOptions): void {
  const {
    testApi: { describe, expect, it },
    adapter,
    syntheticCanonical,
    nativeFixtures,
    unmanagedFieldCases = [],
    securityRejectionCases = [],
  } = options;

  describe(`${adapter.target} adapter contract`, () => {
    it('normalize(read(write(C))) = normalize(C) for a synthetic Canonical fixture', withTempRoot(async (root) => {
      const changes = await adapter.write(syntheticCanonical, { artifactRoot: root, scope: 'project' });
      applyChangesOrThrow(root, changes);
      const roundTripped = await adapter.read({ artifactRoot: root, scope: 'project' });
      expect(roundTripped).toEqual(syntheticCanonical);
    }));

    it('a second write() with the same synthetic Canonical produces zero changes (idempotent)', withTempRoot(async (root) => {
      applyChangesOrThrow(root, await adapter.write(syntheticCanonical, { artifactRoot: root, scope: 'project' }));
      const second = await adapter.write(syntheticCanonical, { artifactRoot: root, scope: 'project' });
      expect(second).toEqual([]);
    }));

    for (const uc of unmanagedFieldCases) {
      it(`preserves unmanaged content in an existing "${uc.relativePath}" (${uc.name})`, withTempRoot(async (root) => {
        const absolute = path.join(root, uc.relativePath);
        fs.mkdirSync(path.dirname(absolute), { recursive: true });
        fs.writeFileSync(absolute, uc.seedContent);
        applyChangesOrThrow(root, await adapter.write(syntheticCanonical, { artifactRoot: root, scope: 'project' }));
        uc.assertPreserved(fs.readFileSync(absolute, 'utf8'));
      }));
    }

    for (const sc of securityRejectionCases) {
      it(`rejects a literal-looking credential ("${sc.name}")`, async () => {
        await expect(adapter.read({ artifactRoot: sc.root, scope: 'project', ...sc.readContext })).rejects.toThrow(
          sc.expectedErrorSubstring,
        );
      });
    }

    for (const fixture of nativeFixtures) {
      it(`normalize(read(write(read(N)))) = normalize(read(N)) for the "${fixture.name}" native fixture`, withTempRoot(async (freshRoot) => {
        const nativeCanonical = await adapter.read({ artifactRoot: fixture.root, scope: 'project', ...fixture.readContext });
        fixture.setupTempRoot?.(freshRoot);
        applyChangesOrThrow(
          freshRoot,
          await adapter.write(nativeCanonical, { artifactRoot: freshRoot, scope: 'project', ...fixture.writeContext }),
        );
        const roundTripped = await adapter.read({ artifactRoot: freshRoot, scope: 'project', ...fixture.readContext });
        expect(roundTripped).toEqual(nativeCanonical);
      }));

      if (fixture.confirmNatively) {
        it(
          `passes native confirmation for the "${fixture.name}" Artifact kind`,
          withTempRoot(async (freshRoot) => {
            const nativeCanonical = await adapter.read({ artifactRoot: fixture.root, scope: 'project', ...fixture.readContext });
            fixture.setupTempRoot?.(freshRoot);
            applyChangesOrThrow(
              freshRoot,
              await adapter.write(nativeCanonical, { artifactRoot: freshRoot, scope: 'project', ...fixture.writeContext }),
            );
            await fixture.confirmNatively!(freshRoot);
          }),
          fixture.nativeConfirmationTimeoutMs,
        );
      }
    }
  });
}

function projectApply(cli: string, adapter: string, home: string, cwd: string, expect: ExpectStatic, scope: ApplyScope = 'project') {
  return function apply(code: number, ...args: string[]) {
    const profile = process.env.AI_JUE_PROFILE_LIFECYCLE === '1';
    const start = profile ? performance.now() : 0;
    const result = spawnSync(process.execPath, [cli, 'apply', '--adapter', adapter, '--scope', scope, ...args], {
      cwd, encoding: 'utf8', timeout: 15000, env: {
        HOME: home, USERPROFILE: home, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        AI_JUE_DISABLE_AUTO_INSTALL: '1', AI_JUE_LANG: 'en',
      },
    });
    if (profile) {
      const phase = args.filter(arg => ['--retire-output', '--restore-output', '--dry-run', '--check'].includes(arg)).join('+') || 'apply';
      const status = result.error && 'code' in result.error ? result.error.code : result.status ?? 'no-exit';
      console.log(`LIFECYCLE_TIMING adapter=${adapter} phase=${phase} ms=${Math.round(performance.now() - start)} status=${status}`);
    }
    const out = result.stdout + result.stderr;
    expect(result.status, out).toBe(code);
    return out;
  };
}

/** Use the caller's CLI and installed Extension so Core has no dependency on
 * either. Each pair of complete fixtures omits exactly one mapped output. */
export function defineOutputLifecycleSuite(options: {
  testApi: AdapterContractSuiteOptions['testApi'];
  cli: string;
  extension: string;
  adapter: string;
  file: string;
  keys?: string[];
  initial: CanonicalDocument;
  remaining: CanonicalDocument;
}): void {
  const { testApi: { it, expect }, cli, extension, adapter, file, keys = [] } = options;
  const label = [file, ...keys].join(' / ');
  it(`${adapter} retains, retires and restores ${label}`, withTempRoot(async temp => {
    const home = fs.realpathSync(temp);
    const cwd = path.join(home, 'project');
    fs.mkdirSync(cwd);
    const target = resolvePathWithinRoot(cwd, file, { rejectSymlinks: true });
    const configure = (doc: CanonicalDocument) => fs.writeFileSync(path.join(cwd, 'jue.config.js'),
      'module.exports=' + JSON.stringify({ ...doc, extensions: [extension] }));
    const apply = projectApply(cli, adapter, home, cwd, expect);
    const read = () => fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : undefined;
    configure(options.initial);
    apply(0);
    const original = read();
    expect(original).toBeTruthy();
    configure(options.remaining);
    apply(0);
    expect(read()).toBe(original);
    const row = apply(0, '--dry-run').split('\n').find(line => line.includes(label));
    const id = row?.match(/--retire-output ([a-f0-9]+)/)?.[1];
    expect(id, row).toBeTruthy();
    for (const action of ['--retire-output', '--restore-output']) {
      const before = read();
      const preview = apply(0, action, id!, '--dry-run');
      const digest = preview.match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
      expect(digest, preview).toBeTruthy();
      apply(1, action, id!);
      const confirmed = [action, id!, '--confirm-plan', digest!];
      apply(3, ...confirmed, '--check');
      expect(read()).toBe(before);
      apply(0, ...confirmed);
      apply(0, ...confirmed, '--check');
      if (keys.length) {
        const expected = JSON.parse(original!);
        const parent = keys.slice(0, -1).reduce((value, key) => value[key], expected);
        expect(Object.prototype.hasOwnProperty.call(parent, keys[keys.length - 1])).toBe(true);
        if (action === '--retire-output') delete parent[keys[keys.length - 1]];
        expect(JSON.parse(read()!)).toEqual(expected);
      } else {
        expect(read()).toBe(action === '--retire-output' ? undefined : original);
      }
      apply(0, '--check');
    }
  }), 60000);
}

/** Project-level file evidence for two Adapters mapping team.v1 and team.v2
 * to the same targets. Supply absolute CLI and Extension paths. */
type SharedConsumerSuiteOptions = {
  testApi: AdapterContractSuiteOptions['testApi'];
  cli: string;
  extensions: readonly string[];
  adapter: string;
  peer: string;
  kind: 'skill' | 'service';
  /** Relative sibling file for skills, or the same container for services. */
  neighborFile: string;
  /** JSON path to the named service map; required for service fixtures. */
  serviceKeys?: readonly string[];
  file: string;
};

function sharedConsumerFixture(options: SharedConsumerSuiteOptions, temp: string) {
  const { testApi: { expect }, cli, adapter, peer, extensions, kind } = options;
  const home = fs.realpathSync(temp);
  const project = path.join(home, 'project');
  fs.mkdirSync(project);
  const file = resolvePathWithinRoot(project, options.file, { rejectSymlinks: true });
  const apply = projectApply(cli, adapter, home, project, expect);
  const skill = kind === 'skill';
  function preview(...args: string[]) {
    const output = apply(0, ...args, "--dry-run");
    const digest = output.match(/--confirm-plan ([a-f0-9]{64})/)?.[1];
    expect(digest, output).toBeDefined();
    return ["--confirm-plan", digest!];
  }
  const readNeighbor = () => {
    const content = fs.readFileSync(
      resolvePathWithinRoot(project, options.neighborFile, { rejectSymlinks: true }), 'utf8',
    );
    if (skill) return content;
    if (!options.serviceKeys) throw new Error('Service fixtures require serviceKeys');
    return withoutSharedEntry(content, options.serviceKeys, 'team.v1');
  };
  const both = ["--adapter", peer];
  const write = (first: string | undefined, second = "neighbor") => {
    const entries = Object.fromEntries([["team.v1", first], ["team.v2", second]].filter(([, prompt]) => prompt !== undefined).map(([name, prompt]) =>
      [name, skill ? { name, description: "Shared", prompt } : { command: "node", args: [prompt] }]));
    fs.writeFileSync(path.join(project, "jue.config.js"), "module.exports=" + JSON.stringify({
      extensions,
      ...(skill ? { skills: entries } : { mcp: { servers: entries } }),
    }));
  };
  function findDetach() {
    const report = apply(0, "--dry-run");
    const line = report.split("\n").find(line => line.includes("team.v1") && line.includes("--detach-consumer"));
    const id = line?.match(/--shared-asset ([a-f0-9]{16})/)?.[1];
    expect(id, report).toBeTruthy();
    const detach = ["--detach-consumer", peer, "--shared-asset", id!];
    return { id: id!, detach };
  }
  return { home, project, file, apply, skill, preview, readNeighbor, both, write, findDetach };
}

export function defineSharedConsumerSuite(options: SharedConsumerSuiteOptions): void {
  const { testApi: { it, expect }, cli, adapter, peer, kind } = options;
  it(`shared consumer: ${adapter} detaches only the selected shared ${kind} and invalidates old approvals on rejoin (${peer})`, withTempRoot(async temp => {
    const { file, apply, skill, preview, readNeighbor, both, write, findDetach } = sharedConsumerFixture(options, temp);
    write("original");
    apply(0, ...both);
    const before = fs.readFileSync(file, "utf8");
    const neighbor = readNeighbor();
    expect(JSON.stringify(neighbor)).toContain("neighbor");
    write("updated");
    expect(apply(1)).toContain(peer);
    expect(fs.readFileSync(file, "utf8")).toBe(before);
    write("original");
    const { id, detach } = findDetach();
    const token = preview(...detach);
    apply(3, ...detach, ...token, "--check");
    for (const bad of [[], ["--confirm-plan", "stale"], ["--skip-unsupported"], ["--adapter", peer],
      ["--restore-skill", "team.v1"], ["--sync"], ["--skill", "team.v1"]]) apply(1, ...detach, ...bad);
    apply(1, "--shared-asset", id!);
    apply(1, "--detach-consumer", adapter, "--shared-asset", id!, "--dry-run");
    expect(fs.readFileSync(file, "utf8")).toBe(before);
    const edited = skill ? before + "edited" : JSON.stringify({ ...JSON.parse(before), sibling: "unrelated" });
    fs.writeFileSync(file, edited);
    apply(1, ...detach, ...token);
    expect(fs.readFileSync(file, "utf8")).toBe(edited);
    fs.writeFileSync(file, before);
    const fresh = preview(...detach);
    apply(0, ...detach, ...fresh);
    apply(0, ...detach, ...fresh, "--check");
    expect(fs.readFileSync(file, "utf8")).toBe(before);
    write("updated");
    apply(0);
    const updated = fs.readFileSync(file, "utf8");
    expect(updated).toContain("updated");
    expect(readNeighbor()).toEqual(neighbor);
    write("updated", "changed");
    apply(1);
    expect(fs.readFileSync(file, "utf8")).toBe(updated);
    expect(readNeighbor()).toEqual(neighbor);
    write("original");
    apply(0);
    apply(0, ...both);
    apply(1, ...detach, ...fresh);
    expect(preview(...detach)).not.toEqual(fresh);
    write("updated");
    apply(1);
    expect(readNeighbor()).toEqual(neighbor);
  }), 45000);
  it(`shared consumer: ${adapter} rejects foreign source, scope and last-consumer removal (${peer}, ${kind})`, withTempRoot(async temp => {
    const { home, project, apply, preview, both, write, findDetach } = sharedConsumerFixture(options, temp);
    write("original");
    apply(0, ...both);
    const { id, detach } = findDetach();
    const token = preview(...detach);
    const foreign = path.join(home, 'foreign');
    fs.mkdirSync(foreign);
    fs.copyFileSync(path.join(project, 'jue.config.js'), path.join(foreign, 'jue.config.js'));
    const before = sharedFixtureDigest(home);
    apply(1, ...detach, ...token, '--config', foreign);
    expect(sharedFixtureDigest(home)).toBe(before);
    const wrongScope = projectApply(cli, adapter, home, project, expect, 'user');
    wrongScope(1, ...detach, ...token);
    expect(sharedFixtureDigest(home)).toBe(before);
    apply(3, ...detach, ...token, '--check');
    expect(sharedFixtureDigest(home)).toBe(before);
    apply(0, ...detach, ...token);
    const after = sharedFixtureDigest(home);
    const last = ['--detach-consumer', adapter, '--shared-asset', id, '--dry-run'];
    apply(1, ...last);
    expect(sharedFixtureDigest(home)).toBe(after);
    const departed = projectApply(cli, peer, home, project, expect);
    departed(1, ...last);
    expect(sharedFixtureDigest(home)).toBe(after);
    apply(0, ...detach, ...token, '--check');
    expect(sharedFixtureDigest(home)).toBe(after);
  }), 45000);
  it(`shared consumer: ${adapter} cannot retire a shared or detached ${kind} (${peer})`, withTempRoot(async temp => {
    const { home, apply, skill, preview, both, write, findDetach } = sharedConsumerFixture(options, temp);
    write("original");
    apply(0, ...both);
    const { id, detach } = findDetach();
    const retire = skill ? ["--retire-skill", "team.v1"] : ["--retire-output", id];
    const assertBlocked = () => {
      write(undefined);
      const before = sharedFixtureDigest(home);
      apply(1, ...retire, "--dry-run");
      expect(sharedFixtureDigest(home)).toBe(before);
    };
    assertBlocked();
    write("original");
    apply(0, ...detach, ...preview(...detach));
    assertBlocked();
  }), 45000);
}

/** Compare synthetic fixture state without exposing its contents in test diagnostics. */
export { sharedFixtureDigest };
