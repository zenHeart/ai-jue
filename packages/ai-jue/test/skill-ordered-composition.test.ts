import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { loadPreset } from '../src/preset';
import { resolveFinalConfig } from '../src/resolver';

describe('explicit nested Preset Skill composition', () => {
  it.each([['alpha', 'beta'], ['beta', 'alpha']])('keeps only the complete winning bundle: %s -> %s', async (first, last) => {
    const enclosing = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-ordered-skill-'));
    const root = path.join(enclosing, 'project');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const modules = path.join(root, 'node_modules');
      for (const name of ['alpha', 'beta']) {
        const pkg = path.join(modules, 'jue-preset-' + name);
        const skill = path.join(pkg, 'skills/review.zh');
        fs.mkdirSync(path.join(skill, 'references'), { recursive: true });
        fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'jue-preset-' + name, version: '1.0.0' }));
        fs.writeFileSync(path.join(skill, 'SKILL.md'), '---\ndescription: ' + name + (name === 'alpha' ? '\nallowed-tools: Read' : '') + '\n---\nBody ' + name);
        fs.writeFileSync(path.join(skill, 'references', name + '.md'), 'Only ' + name);
        if (name === 'alpha') {
          fs.mkdirSync(path.join(pkg, 'skills/review'), { recursive: true });
          fs.writeFileSync(path.join(pkg, 'skills/review/SKILL.md'), 'Distinct dotted-ID neighbor');
        }
      }
      const parent = path.join(modules, 'jue-preset-ordered-probe');
      fs.mkdirSync(parent, { recursive: true });
      fs.writeFileSync(path.join(parent, 'package.json'), JSON.stringify({
        name: 'jue-preset-ordered-probe', version: '1.0.0', ai: { presets: [first, last] },
      }));
      const options = { baseDir: root, cacheDir: path.join(root, 'cache') };
      const winner = await loadPreset(last, options);
      const result = await loadPreset('ordered-probe', options);
      expect(result.skills?.review?.content).toContain('Distinct dotted-ID neighbor');
      expect(result.skills?.['review.zh']?.content).toContain('Body ' + last);
      expect(result.skills?.['review.zh']).toEqual(winner.skills?.['review.zh']);
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn.mock.calls.flat().join(' ')).toContain('review.zh');
      expect(warn.mock.calls.flat().join(' ')).toContain('jue-preset-' + first);
      expect(warn.mock.calls.flat().join(' ')).toContain('jue-preset-' + last);
      warn.mockClear();
      const final = await resolveFinalConfig({ presets: [first, last] }, { ...options, configRoot: root, home: path.join(root, 'home') });
      expect(final.skills?.['review.zh']?.references).toEqual(winner.skills?.['review.zh']?.references);
      expect(final.skills?.['review.zh']?.content).toContain('Body ' + last);
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockClear();
      await resolveFinalConfig({ presets: ['alpha'] }, { ...options, configRoot: root, home: path.join(root, 'home') });
      expect(warn).not.toHaveBeenCalled();

      const home = path.join(root, 'home');
      fs.mkdirSync(home, { recursive: true });
      const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home, AI_JUE_DISABLE_AUTO_INSTALL: '1' };
      // Model CI's enclosing worktree and give the fixture its own authorized project root.
      for (const cwd of [enclosing, root]) execFileSync('git', ['init', '-q'], { cwd, env });
      const configure = (presets: string[]) => fs.writeFileSync(path.join(root, 'jue.config.js'), 'module.exports = ' + JSON.stringify({ presets }));
      const cli = path.resolve(__dirname, '../dist/cli.js');
      const invoke = (flags: string[]) => spawnSync(process.execPath, [cli, 'apply', '--adapter', 'claude', '--scope', 'project', ...flags], {
        cwd: root, encoding: 'utf8', timeout: 15000,
        env,
      });
      const target = path.join(root, '.claude/skills/review.zh');
      const warning = 'Skill conflict: "review.zh" from "jue-preset-' + last + '" overrides "jue-preset-' + first + '"';
      configure([first]);
      const uncontested = invoke(['--dry-run']);
      expect(uncontested.status, uncontested.stdout + uncontested.stderr).toBe(0);
      expect(uncontested.stdout + uncontested.stderr).not.toContain('Skill conflict:');
      expect(fs.existsSync(target)).toBe(false);
      for (const name of [first, last]) {
        const wrapper = path.join(modules, 'jue-preset-wrapper-' + name);
        fs.mkdirSync(wrapper, { recursive: true });
        fs.writeFileSync(path.join(wrapper, 'package.json'), JSON.stringify({
          name: 'jue-preset-wrapper-' + name, version: '1.0.0', ai: { presets: [name] },
        }));
      }
      configure(['wrapper-' + first, 'wrapper-' + last]);
      const nested = invoke(['--dry-run']);
      expect(nested.status, nested.stdout + nested.stderr).toBe(0);
      expect(nested.stderr).toContain('Skill conflict: "review.zh" from "jue-preset-wrapper-' + last + ' -> jue-preset-' + last + '" overrides "jue-preset-wrapper-' + first + ' -> jue-preset-' + first + '"');
      expect(nested.stdout).not.toContain('Skill conflict:');
      expect(nested.stderr.split('\n').find(line => line.includes('Skill conflict:'))).not.toContain(root);
      expect(fs.existsSync(target)).toBe(false);
      configure([first, last]);
      const preview = invoke(['--dry-run']);
      expect(preview.status, preview.stdout + preview.stderr).toBe(0);
      expect(preview.stderr).toContain(warning);
      expect(preview.stdout).not.toContain('Skill conflict:');
      expect(fs.existsSync(target)).toBe(false);
      const applied = invoke([]);
      expect(applied.status, applied.stdout + applied.stderr).toBe(0);
      expect(applied.stderr).toContain(warning);
      expect(applied.stdout).not.toContain('Skill conflict:');
      expect(fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8')).toContain('Body ' + last);
      expect(fs.readdirSync(path.join(target, 'references'))).toEqual([last + '.md']);
      for (const name of [first, last]) {
        expect(fs.readFileSync(path.join(modules, 'jue-preset-' + name, 'skills/review.zh/references', name + '.md'), 'utf8')).toBe('Only ' + name);
      }
      expect(execFileSync('git', ['status', '--porcelain', '--ignored', '--', '.', ':(exclude)project'], { cwd: enclosing, env, encoding: 'utf8' })).toBe('');
    } finally {
      warn.mockRestore();
      fs.rmSync(enclosing, { recursive: true });
    }
  }, 30000);
});

describe('recursive Preset Skill declaration chains', () => {
  it('identifies leaf providers through wrappers without claiming ownership', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-skill-origin-'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const makePreset = (name: string, presets: string[], body?: string) => {
        const pkg = path.join(root, 'node_modules', 'jue-preset-' + name);
        fs.mkdirSync(pkg, { recursive: true });
        fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({
          name: 'jue-preset-' + name, version: '1.0.0', ai: { presets },
        }));
        if (body) {
          const skill = path.join(pkg, 'skills/review.zh');
          fs.mkdirSync(skill, { recursive: true });
          fs.writeFileSync(path.join(skill, 'SKILL.md'), body);
        }
      };
      makePreset('leaf-a', [], 'Body A');
      makePreset('leaf-b', [], 'Body B');
      makePreset('wrapper-a', ['leaf-a']);
      makePreset('wrapper-b', ['leaf-b']);
      const options = { baseDir: root, configRoot: root, home: path.join(root, 'home') };
      const result = await resolveFinalConfig({ presets: ['wrapper-a', 'wrapper-b'] }, options);
      expect(result.skills?.['review.zh']?.content).toContain('Body B');
      expect(warn).toHaveBeenCalledTimes(1);
      const diagnostic = warn.mock.calls.flat().join(' ');
      expect(diagnostic).toContain('jue-preset-wrapper-a -> jue-preset-leaf-a');
      expect(diagnostic).toContain('jue-preset-wrapper-b -> jue-preset-leaf-b');
      expect(diagnostic).not.toContain(root);
      warn.mockClear();
      makePreset('wrapper-b', ['leaf-b'], 'Wrapper body');
      const composite = await resolveFinalConfig({ presets: ['wrapper-a', 'wrapper-b'] }, options);
      expect(composite.skills?.['review.zh']?.content).toContain('Wrapper body');
      expect(warn.mock.calls.flat().join(' ')).toContain('jue-preset-wrapper-b -> jue-preset-leaf-b + self assets');
    } finally {
      warn.mockRestore();
      fs.rmSync(root, { recursive: true });
    }
  });
});

describe('explicit direct Skill reference precedence', () => {
  it.each(['project', 'preset'])('replaces inherited bundle at the %s reference layer', async layer => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jue-direct-skill-'));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const modules = path.join(root, 'node_modules');
      const base = path.join(modules, 'jue-preset-base-fixture');
      const child = path.join(modules, 'jue-preset-child-fixture');
      const inherited = path.join(base, 'skills/review.zh');
      const owner = layer === 'project' ? root : child;
      const source = path.join(owner, 'direct');
      for (const dir of [inherited, source]) fs.mkdirSync(path.join(dir, 'references'), { recursive: true });
      fs.writeFileSync(path.join(base, 'package.json'), JSON.stringify({ name: 'jue-preset-base-fixture', version: '1.0.0' }));
      fs.writeFileSync(path.join(inherited, 'SKILL.md'), '---\ndescription: inherited\nallowed-tools: Read\n---\nInherited body');
      fs.writeFileSync(path.join(inherited, 'references/old.md'), 'old attachment');
      fs.mkdirSync(path.join(base, 'skills/review'), { recursive: true });
      fs.writeFileSync(path.join(base, 'skills/review/SKILL.md'), 'Distinct neighbor');
      fs.writeFileSync(path.join(source, 'SKILL.md'), '---\nname: review.zh\ndescription: direct\n---\nDirect body');
      fs.writeFileSync(path.join(source, 'references/new.md'), 'new attachment');
      const capabilities = { 'review.zh': { type: 'skill' as const, source: 'file:./direct', path: './' } };
      const options = { baseDir: root, configRoot: root, home: path.join(root, 'home') };
      fs.mkdirSync(child, { recursive: true });
      fs.writeFileSync(path.join(child, 'package.json'), JSON.stringify({
        name: 'jue-preset-child-fixture', version: '1.0.0',
        ai: { presets: ['base-fixture'], capabilities },
      }));
      const result = await resolveFinalConfig(layer === 'project'
        ? { presets: ['base-fixture'], capabilities }
        : { presets: ['child-fixture'] }, options);
      const winner = await resolveFinalConfig({ capabilities: { 'review.zh': { ...capabilities['review.zh'], source: 'file:' + source } } }, options);
      expect(result.skills?.['review.zh']).toEqual(winner.skills?.['review.zh']);
      expect(result.skills?.review?.content).toContain('Distinct neighbor');
      expect(warn).toHaveBeenCalledTimes(1);
      const warning = warn.mock.calls.flat().join(' ');
      expect(warning).toContain('Skill conflict: "review.zh"');
      expect(warning).toContain('jue-preset-base-fixture');
      expect(warning).toContain(layer === 'project' ? 'project (capability references)' : 'jue-preset-child-fixture (capability references)');
      expect(warning).not.toContain(root);
      expect(fs.readFileSync(path.join(inherited, 'references/old.md'), 'utf8')).toBe('old attachment');
      expect(fs.readFileSync(path.join(source, 'references/new.md'), 'utf8')).toBe('new attachment');
      const home = path.join(root, 'home');
      fs.mkdirSync(home, { recursive: true });
      const env = { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home,
        USERPROFILE: home, AI_JUE_DISABLE_AUTO_INSTALL: '1', AI_JUE_LANG: 'en' };
      execFileSync('git', ['init', '-q'], { cwd: root, env });
      fs.writeFileSync(path.join(root, 'jue.config.js'), 'module.exports = ' + JSON.stringify(
        layer === 'project' ? { presets: ['base-fixture'], capabilities } : { presets: ['child-fixture'] },
      ));
      const cli = path.resolve(__dirname, '../dist/cli.js');
      const invoke = (...flags: string[]) => spawnSync(process.execPath,
        [cli, 'apply', '--adapter', 'claude', '--scope', 'project', ...flags],
        { cwd: root, env, encoding: 'utf8', timeout: 15000 });
      const target = path.join(root, '.claude/skills/review.zh');
      const preview = invoke('--dry-run');
      expect(preview.status, preview.stdout + preview.stderr).toBe(0);
      expect(preview.stderr).toContain('Skill conflict: "review.zh"');
      expect(preview.stdout).not.toContain('Skill conflict:');
      expect(fs.existsSync(target)).toBe(false);
      const applied = invoke();
      expect(applied.status, applied.stdout + applied.stderr).toBe(0);
      const body = fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8');
      expect(body).toContain('Direct body');
      expect(body).not.toContain('allowed-tools');
      expect(fs.readdirSync(path.join(target, 'references'))).toEqual(['new.md']);
      const check = invoke('--check');
      expect(check.status, check.stdout + check.stderr).toBe(0);
      const attachment = path.join(target, 'references/new.md');
      const neighbor = path.join(root, '.claude/skills/review/SKILL.md');
      const neighborBytes = fs.readFileSync(neighbor);
      // Snapshot only the disposable fixture's native tree and both runtime roots.
      // Hash bytes instead of including generated signing material in assertions.
      const snapshot = () => {
        const entries: Record<string, string> = {};
        const visit = (dir: string) => {
          for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
            const file = path.join(dir, item.name);
            const key = path.relative(root, file);
            if (item.isDirectory()) {
              entries[key] = 'directory';
              visit(file);
            } else {
              entries[key] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
            }
          }
        };
        for (const dir of ['.claude', '.ai-jue', 'home/.ai-jue']) visit(path.join(root, dir));
        return entries;
      };
      const clean = snapshot();
      expect(Object.keys(clean).some(key => key.startsWith(path.join('.ai-jue', 'receipts') + path.sep))).toBe(true);
      const config = path.join(root, 'jue.config.js');
      const originalConfig = fs.readFileSync(config);
      fs.writeFileSync(config, 'module.exports = ' + JSON.stringify({ presets: ['base-fixture'] }));
      // A clean receipt permits updates within its authority, not implicit attachment retirement.
      for (const flags of [['--dry-run'], ['--check'], []]) {
        const rejected = invoke(...flags);
        expect(rejected.status, rejected.stdout + rejected.stderr).toBe(1);
        expect(rejected.stdout + rejected.stderr).toContain('Skill conflict');
        expect(snapshot()).toEqual(clean);
      }
      fs.writeFileSync(config, originalConfig);
      const restored = invoke('--check');
      expect(restored.status, restored.stdout + restored.stderr).toBe(0);
      expect(snapshot()).toEqual(clean);
      fs.writeFileSync(attachment, 'Local edit');
      const edited = snapshot();
      const assertProtected = () => {
        for (const flags of [['--dry-run'], ['--check'], []]) {
          const rejected = invoke(...flags);
          expect(rejected.status, rejected.stdout + rejected.stderr).toBe(1);
          expect(fs.readFileSync(attachment, 'utf8')).toBe('Local edit');
          expect(fs.readFileSync(path.join(target, 'SKILL.md'), 'utf8')).toBe(body);
          expect(fs.readdirSync(path.join(target, 'references'))).toEqual(['new.md']);
          expect(fs.readFileSync(neighbor)).toEqual(neighborBytes);
          expect(snapshot()).toEqual(edited);
        }
      };
      assertProtected();
      // Switching the declared winner cannot grant permission to overwrite a local edit.
      fs.writeFileSync(path.join(root, 'jue.config.js'), 'module.exports = ' + JSON.stringify({ presets: ['base-fixture'] }));
      assertProtected();
      expect(fs.readFileSync(path.join(inherited, 'references/old.md'), 'utf8')).toBe('old attachment');
      expect(fs.readFileSync(path.join(source, 'references/new.md'), 'utf8')).toBe('new attachment');

    } finally {
      warn.mockRestore();
      fs.rmSync(root, { recursive: true });
    }
  }, 30000);
});
