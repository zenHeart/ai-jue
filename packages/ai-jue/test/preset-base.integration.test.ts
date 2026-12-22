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
    const config = await resolveFinalConfig({ presets: ['base'], language: 'en' }, source);

    expect(config.context?.global).toBeTruthy();
    for (const command of CORE_COMMANDS) {
      expect(config.commands?.[command]).toBeDefined();
      expect(config.commands?.[command]?.prompt).toBeTruthy();
    }
  });

  it('loads every user-facing skill in both supported languages', async () => {
    const english = await resolveFinalConfig({ presets: ['base'], language: 'en' }, source);
    const chinese = await resolveFinalConfig({ presets: ['base'], language: 'zh' }, source);

    expect(Object.keys(english.skills ?? {})).toEqual(ASSET_SKILLS);
    for (const locale of [english, chinese]) {
      const skill = locale.skills?.jue;
      const links = [...(skill?.content ?? '').matchAll(/references\/([a-z.]+\.md)/g)];
      expect(links).toHaveLength(4);
      expect(links.map(([, ref]) => ref)).toEqual(
        expect.arrayContaining([expect.stringMatching(/^preset(\.en)?\.md$/)]),
      );
      for (const [, ref] of links) expect(skill?.references?.[ref]).toBeTruthy();
    }
    for (const name of ASSET_SKILLS) {
      expect(english.skills?.[name]?.name).toBe(name);
      expect(english.skills?.[name]?.content).not.toMatch(/[一-鿿]/);
      expect(chinese.skills?.[name]?.name).toBe(name);
      expect(chinese.skills?.[name]?.content).toMatch(/[一-鿿]/);
    }
    expect(english.skills?.['jue']?.content).toContain('Jue collaboration workflow');
    expect(chinese.skills?.['jue']?.content).toContain('Jue 协作工作流');
  });

  it('includes both skill locales in the npm tarball', () => {
    const baseDir = path.join(process.cwd(), 'packages', 'jue-preset-base');
    const result = spawnSync(
      'npm',
      ['pack', '--dry-run', '--ignore-scripts', '--json', '--cache', path.join(outDir, 'npm-cache')],
      { cwd: baseDir, encoding: 'utf8' },
    );

    expect(result.status, result.stderr).toBe(0);
    const packed = JSON.parse(result.stdout)[0];
    const paths = packed.files.map((entry: { path: string }) => entry.path);
    expect(paths).toEqual(expect.arrayContaining(
      ASSET_SKILLS.flatMap((name) => [
        `skills/${name}/SKILL.md`,
        `skills/${name}/SKILL.en.md`,
      ]),
    ));
  });

  it('writes every user-facing skill for Claude and Codex with shared Grok skills', async () => {
    const config = await resolveFinalConfig({ presets: ['base'], language: 'en' }, source);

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

  it('checks bilingual completeness of AGENTS, commands, and skills in base preset', () => {
    const baseDir = path.join(process.cwd(), 'packages', 'jue-preset-base');
    expect(fs.existsSync(path.join(baseDir, 'AGENTS.md'))).toBe(true);
    expect(fs.existsSync(path.join(baseDir, 'AGENTS.en.md'))).toBe(true);

    const commandsDir = path.join(baseDir, 'commands');
    const commandNames = fs
      .readdirSync(commandsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const name of commandNames) {
      const commandDir = path.join(commandsDir, name);
      expect(fs.existsSync(path.join(commandDir, 'prompt.md'))).toBe(true);
      expect(fs.existsSync(path.join(commandDir, 'prompt.en.md'))).toBe(true);
    }

    const skillsDir = path.join(baseDir, 'skills');
    const skillNames = fs
      .readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name);

    for (const name of skillNames) {
      const skillDir = path.join(skillsDir, name);
      expect(fs.existsSync(path.join(skillDir, 'SKILL.md'))).toBe(true);
      expect(fs.existsSync(path.join(skillDir, 'SKILL.en.md'))).toBe(true);
    }
  });
});
