import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveFinalConfig } from '../src/resolver';
import claudeExtension from '../../ai-jue-adapter-claude/src/index';
import codexExtension from '../../ai-jue-adapter-codex/src/index';
import { applyExtension } from './helpers/apply-extension';

describe('jue-preset-internal bootstrap integration', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-internal-integration-'));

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

  it('loads internal AGENTS, internal commands, and nested base commands', async () => {
    const config = await resolveFinalConfig({ presets: ['internal'], language: 'zh-CN' }, source);

    expect(config.context?.global).toBeTruthy();
    expect(config.commands?.['repo-governance']?.prompt).toBeTruthy();
    expect(config.commands?.impl?.prompt).toBeTruthy();
    expect(config.skills?.['adapter-creator']?.content).toBeTruthy();
  });

  it('consumes internal preset across all adapters for self-bootstrap outputs', async () => {
    const config = await resolveFinalConfig({ presets: ['internal'], language: 'zh-CN' }, source);

    await Promise.all([
      applyExtension(claudeExtension, config, outDir),
      applyExtension(codexExtension, config, outDir),
    ]);

    expect(fs.existsSync(path.join(outDir, 'CLAUDE.md'))).toBe(true);
    const instructions = fs.readFileSync(path.join(outDir, 'AGENTS.md'), 'utf8');
    const rules = Object.entries(config.rules ?? {});
    const commands = Object.entries(config.commands ?? {});
    expect(rules.length).toBeGreaterThan(0);
    expect(commands.length).toBeGreaterThan(0);
    for (const [id, rule] of rules) {
      expect(instructions).toContain('## Rule: ' + id);
      expect(instructions).toContain((rule.prompt ?? rule.content)!.trim());
    }
    for (const [id, command] of commands) {
      const dir = path.join(outDir, '.agents/skills', 'jue-command-' + id);
      const skill = fs.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
      expect(skill).toContain((command.prompt ?? command.content)!.trim());
      for (const trigger of command.triggers ?? []) expect(skill).toContain(trigger);
      expect(fs.readFileSync(path.join(dir, 'agents/openai.yaml'), 'utf8'))
        .toContain('allow_implicit_invocation: false');
    }
  });

  it('keeps documentation claims consistent with shipped internal assets', () => {
    const internalDir = path.join(process.cwd(), 'packages', 'jue-preset-internal');
    const agentsPath = path.join(internalDir, 'AGENTS.md');
    const commandPath = path.join(
      internalDir,
      'commands',
      'repo-governance',
      'prompt.md',
    );
    const skillPath = path.join(
      internalDir,
      'skills',
      'adapter-creator',
      'SKILL.md',
    );

    expect(fs.existsSync(agentsPath)).toBe(true);
    expect(fs.existsSync(commandPath)).toBe(true);
    expect(fs.existsSync(skillPath)).toBe(true);
  });
});
