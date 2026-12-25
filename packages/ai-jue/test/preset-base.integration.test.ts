import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { resolveFinalConfig } from '../src/resolver';
import claudeExtension from '../../ai-jue-adapter-claude/src/index';
import codexExtension from '../../ai-jue-adapter-codex/src/index';
import { applyExtension } from './helpers/apply-extension';

const CORE_COMMANDS = [
  'impl',
  'fix',
  'explain',
  'refactor',
  'review',
  'test',
  'doc',
  'optimize',
  'security',
];

const ASSET_SKILLS = ['jue'];

describe('jue-preset-base integration', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-base-integration-'));

  // Resolve workspace packages without importing the developer's generated project assets.
  const source = { configRoot: outDir, baseDir: process.cwd() };

  beforeEach(() => {
    if (fs.existsSync(outDir)) {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
    fs.mkdirSync(outDir, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(outDir)) {
      fs.rmSync(outDir, { recursive: true, force: true });
    }
  });

  it('loads AGENTS and required command assets from base preset', async () => {
    const config = await resolveFinalConfig({ presets: ['base'] }, source);

    expect(config.context?.global).toBeTruthy();
    expect(Object.keys(config.commands ?? {}).sort()).toEqual([...CORE_COMMANDS].sort());
    for (const command of CORE_COMMANDS) {
      expect(config.commands?.[command]).toBeDefined();
      expect(config.commands?.[command]?.prompt).toMatch(/^# Command: \S/m);
    }
  });

  it('loads the official skill with every linked reference', async () => {
    const config = await resolveFinalConfig({ presets: ['base'] }, source);
    expect(Object.keys(config.skills ?? {})).toEqual(ASSET_SKILLS);
    const skill = config.skills?.jue;
    expect(skill?.content).toContain('Jue collaboration workflow');
    const links = [...(skill?.content ?? '').matchAll(/references\/([a-z0-9._-]+\.md)/gi)].map(([, ref]) => ref);
    for (const topic of ['extract', 'reuse', 'preset', 'sync']) expect(links).toContain(topic + '.md');
    for (const ref of links) expect(skill?.references?.[ref]).toBeTruthy();
  });

  it('ships the project instructions, commands and one skill with its references', () => {
    const baseDir = path.join(process.cwd(), 'packages', 'jue-preset-base');
    const result = spawnSync(
      'npm',
      ['pack', '--dry-run', '--ignore-scripts', '--json', '--cache', path.join(outDir, 'npm-cache')],
      { cwd: baseDir, encoding: 'utf8' },
    );

    expect(result.status, result.stderr).toBe(0);
    const [packed] = Object.values<{ files: { path: string }[] }>(JSON.parse(result.stdout));
    const paths = packed.files.map((entry: { path: string }) => entry.path);
    expect(paths).toContain('AGENTS.md');
    expect(paths.filter(file => file.startsWith('commands/')).sort()).toEqual(
      CORE_COMMANDS.map(name => `commands/${name}/prompt.md`).sort(),
    );
    expect(paths.filter((file: string) => file.startsWith('skills/')).sort()).toEqual([
      'skills/jue/SKILL.md',
      ...['extract', 'preset', 'reuse', 'sync'].map(topic => 'skills/jue/references/' + topic + '.md'),
    ]);
  });

  it('writes instructions and the jue skill for Claude and Codex', async () => {
    const config = await resolveFinalConfig({ presets: ['base'] }, source);

    await Promise.all([
      applyExtension(claudeExtension, config, outDir),
      applyExtension(codexExtension, config, outDir),
    ]);

    expect(fs.existsSync(path.join(outDir, 'CLAUDE.md'))).toBe(true);
    expect(fs.existsSync(path.join(outDir, 'AGENTS.md'))).toBe(true);
    for (const name of ASSET_SKILLS) {
      const skillPaths = [
        path.join(outDir, '.claude', 'skills', name, 'SKILL.md'),
        path.join(outDir, '.agents', 'skills', name, 'SKILL.md'),
      ];
      for (const skillPath of skillPaths) {
        const content = fs.readFileSync(skillPath, 'utf8');
        expect(content).toContain(`name: ${name}`);
        expect(content).toContain('description:');
        expect(content).not.toMatch(/[一-鿿]/);
      }
    }
  });

  it('checks completeness of AGENTS, commands, and skills in base preset', () => {
    const baseDir = path.join(process.cwd(), 'packages', 'jue-preset-base');
    expect(fs.existsSync(path.join(baseDir, 'AGENTS.md'))).toBe(true);

    const commandsDir = path.join(baseDir, 'commands');
    const commandNames = fs
      .readdirSync(commandsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const name of commandNames) {
      const commandDir = path.join(commandsDir, name);
      expect(fs.existsSync(path.join(commandDir, 'prompt.md'))).toBe(true);
    }

    const skillsDir = path.join(baseDir, 'skills');
    const skillNames = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const name of skillNames) {
      const skillDir = path.join(skillsDir, name);
      expect(fs.existsSync(path.join(skillDir, 'SKILL.md'))).toBe(true);
    }
  });
});
