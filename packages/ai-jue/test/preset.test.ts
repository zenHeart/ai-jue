import { describe, it, expect, vi } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadAssetsFromDir, loadPreset, resolvePreset } from '../src/preset';
import { CapabilityRegistry } from 'ai-jue-core';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-preset-test-'));
}

describe('loadAssetsFromDir', () => {
  it('skips empty source directories and entries without a readable asset', async () => {
    const dir = makeTempDir();
    try {
      const sections = ['hooks', 'commands', 'agents', 'rules', 'skills'];
      for (const section of sections) fs.mkdirSync(path.join(dir, section, 'empty'), { recursive: true });
      const config = await loadAssetsFromDir(dir);
      for (const section of sections) expect(config).not.toHaveProperty(section);
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });

  it('selects an exact dotted ID without enumerating sibling skills', async () => {
    const dir = makeTempDir();
    const skills = path.join(dir, 'skills');
    fs.mkdirSync(skills);
    fs.writeFileSync(path.join(skills, 'review.md'), 'Default');
    fs.writeFileSync(path.join(skills, 'review.zh.md'), '原文');
    const scan = vi.spyOn(fs.promises, 'readdir');
    try {
      const config = await loadAssetsFromDir(dir, new Set(['review.zh']));
      expect(config.skills).toEqual({ 'review.zh': { content: '原文' } });
      expect(scan).not.toHaveBeenCalled();
      await expect(loadAssetsFromDir(dir, new Set(['../outside']))).rejects.toThrow(/Invalid/);
    } finally {
      scan.mockRestore();
      fs.rmSync(dir, { recursive: true });
    }
  });

  it.each(['skills', 'skills/review/references'])('refuses a linked asset root %s', async relative => {
    const dir = makeTempDir();
    try {
      const target = path.join(dir, 'private');
      fs.mkdirSync(target);
      if (relative !== 'skills') {
        fs.mkdirSync(path.join(dir, 'skills/review'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'skills/review/SKILL.md'), 'Body');
      }
      fs.symlinkSync(target, path.join(dir, relative), 'junction');
      await expect(loadAssetsFromDir(dir, new Set(['review']))).rejects.toThrow(/Symbolic link/);
    } finally {
      fs.rmSync(dir, { recursive: true });
    }
  });

  it('loads AGENTS.md into context.global', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(path.join(dir, 'AGENTS.md'), '# Global Context');

    const config = await loadAssetsFromDir(dir);
    expect(config.context?.global).toContain('Global Context');
  });

  it('loads commands from commands/*/prompt.md frontmatter', async () => {
    const dir = makeTempDir();
    const commandDir = path.join(dir, 'commands', 'review');
    fs.mkdirSync(commandDir, { recursive: true });
    fs.writeFileSync(
      path.join(commandDir, 'prompt.md'),
      `---
description: Preset command fixture
---
Return the preset marker.`,
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.commands?.review?.description).toBe('Preset command fixture');
    expect(config.commands?.review?.prompt).toBe('Return the preset marker.');
  });

  it('loads BOM and CRLF frontmatter through the canonical parser', async () => {
    const dir = makeTempDir();
    const commandDir = path.join(dir, 'commands', 'windows');
    fs.mkdirSync(commandDir, { recursive: true });
    fs.writeFileSync(
      path.join(commandDir, 'prompt.md'),
      '\uFEFF---\r\ndescription: Windows fixture\r\n---\r\n  Windows body  \r\n',
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.commands?.windows?.description).toBe('Windows fixture');
    expect(config.commands?.windows?.prompt).toBe('  Windows body  \n');
  });

  it('preserves Markdown body whitespace for Preset assets', async () => {
    const dir = makeTempDir();
    const commandDir = path.join(dir, 'commands', 'whitespace');
    fs.mkdirSync(commandDir, { recursive: true });
    fs.writeFileSync(path.join(commandDir, 'prompt.md'), '  indented body  \n');

    const config = await loadAssetsFromDir(dir);
    expect(config.commands?.whitespace?.prompt).toBe('  indented body  \n');
  });

  it('parses markdown yaml frontmatter and merges metadata', async () => {
    const dir = makeTempDir();
    const commandDir = path.join(dir, 'commands', 'inventory');
    fs.mkdirSync(commandDir, { recursive: true });
    fs.writeFileSync(
      path.join(commandDir, 'prompt.md'),
      `---
description: List skill attachments
triggers: [/inventory, /list-assets]
---
Return the skill attachment paths.`,
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.commands?.inventory?.description).toBe('List skill attachments');
    expect(config.commands?.inventory?.triggers).toEqual(['/inventory', '/list-assets']);
    expect(config.commands?.inventory?.prompt).toContain('Return the skill attachment paths.');
    expect(config.commands?.inventory?.prompt).not.toContain('description:');
  });

  it('loads skills from skills/*/SKILL.md frontmatter', async () => {
    const dir = makeTempDir();
    const skillDir = path.join(dir, 'skills', 'adapter-creator');
    fs.mkdirSync(skillDir, { recursive: true });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      `---
name: adapter-creator
description: Build adapter spec and implementation plan
---
# Adapter Creator

Create adapter docs first, then implementation.`,
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.skills?.['adapter-creator']?.name).toBe('adapter-creator');
    expect(config.skills?.['adapter-creator']?.description).toBe(
      'Build adapter spec and implementation plan',
    );
    expect(config.skills?.['adapter-creator']?.content).toContain(
      'Create adapter docs first',
    );
  });

  it('preserves nested text and binary skill resources', async () => {
    const dir = makeTempDir();
    const skillDir = path.join(dir, 'skills', 'deep-skill');
    fs.mkdirSync(path.join(skillDir, 'references', 'protocol', 'roles'), {
      recursive: true,
    });
    fs.mkdirSync(path.join(skillDir, 'assets', 'fixtures'), {
      recursive: true,
    });
    fs.writeFileSync(
      path.join(skillDir, 'SKILL.md'),
      '---\nname: deep-skill\ndescription: Deep skill\n---\nUse nested resources.',
    );
    fs.writeFileSync(
      path.join(skillDir, 'references', 'protocol', 'roles', 'reviewer.md'),
      '# Reviewer',
    );
    const binary = Buffer.from([0, 255, 10, 128]);
    fs.writeFileSync(
      path.join(skillDir, 'assets', 'fixtures', 'sample.bin'),
      binary,
    );

    const config = await loadAssetsFromDir(dir);
    expect(
      config.skills?.['deep-skill']?.references?.[
        'protocol/roles/reviewer.md'
      ],
    ).toBe('# Reviewer');
    expect(
      config.skills?.['deep-skill']?.assets?.['fixtures/sample.bin'],
    ).toEqual({
      content: binary.toString('base64'),
      encoding: 'base64',
    });
  });

  it('loads structured hooks without discarding canonical metadata', async () => {
    const dir = makeTempDir();
    const hookDir = path.join(dir, 'hooks', 'post-edit');
    fs.mkdirSync(hookDir, { recursive: true });
    fs.writeFileSync(
      path.join(hookDir, 'index.json'),
      JSON.stringify({
        script: 'npm test',
        matcher: 'Edit|Write',
        async: true,
        timeout: 30,
      }),
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.hooks?.['post-edit']).toEqual({
      script: 'npm test',
      matcher: 'Edit|Write',
      async: true,
      timeout: 30,
    });
  });

  it('rejects a native server map before composing a preset with another source', async () => {
    const dir = makeTempDir();
    try {
      fs.writeFileSync(path.join(dir, 'mcp.json'), JSON.stringify({
        servers: {}, mcpServers: { handbook: { command: 'node' } },
      }));
      await expect(loadAssetsFromDir(dir)).rejects.toThrow(/mcp\.json.*servers/);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('loads MCP servers from the preset root mcp.json', async () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'mcp.json'),
      JSON.stringify({
        servers: {
          filesystem: {
            command: 'npx',
            args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
            scope: 'project',
          },
        },
      }),
    );

    const config = await loadAssetsFromDir(dir);
    expect(config.mcp?.servers?.filesystem).toEqual({
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-filesystem', '.'],
      scope: 'project',
    });
  });

  it('resolves a project-local installed preset by its short name', async () => {
    const projectDir = makeTempDir();
    const presetDir = makeTempDir();
    const packageDir = path.join(
      projectDir,
      'node_modules',
      'jue-preset-project-local',
    );
    fs.mkdirSync(path.dirname(packageDir), { recursive: true });
    fs.writeFileSync(
      path.join(presetDir, 'package.json'),
      JSON.stringify({ name: 'jue-preset-project-local', version: '1.0.0' }),
    );
    fs.writeFileSync(path.join(presetDir, 'AGENTS.md'), '# Project-local preset');
    fs.symlinkSync(presetDir, packageDir, 'dir');

    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      const config = await loadPreset('project-local');
      expect(config.context?.global).toContain('Project-local preset');
    } finally {
      process.chdir(originalCwd);
    }
  });

  it('merges nested Presets and file: Capability refs before self assets', async () => {
    const projectDir = makeTempDir();
    const sharedSkill = path.join(projectDir, 'shared', 'neutral-skill');
    fs.mkdirSync(sharedSkill, { recursive: true });
    fs.writeFileSync(
      path.join(sharedSkill, 'SKILL.md'),
      '---\ndescription: Shared neutral skill\n---\nShared body',
    );

    const nodeModules = path.join(projectDir, 'node_modules');
    const dependency = path.join(nodeModules, 'jue-preset-dependency');
    const parent = path.join(nodeModules, 'jue-preset-parent');
    fs.mkdirSync(dependency, { recursive: true });
    fs.mkdirSync(parent, { recursive: true });
    fs.writeFileSync(
      path.join(dependency, 'package.json'),
      JSON.stringify({
        name: 'jue-preset-dependency',
        ai: {
          capabilities: {
            'neutral-skill': {
              source: 'file:../../shared/neutral-skill',
              type: 'skill',
            },
          },
        },
      }),
    );
    fs.writeFileSync(
      path.join(parent, 'package.json'),
      JSON.stringify({
        name: 'jue-preset-parent',
        ai: { presets: ['dependency'] },
      }),
    );
    const parentSkill = path.join(parent, 'skills', 'neutral-skill');
    fs.mkdirSync(parentSkill, { recursive: true });
    fs.writeFileSync(
      path.join(parentSkill, 'SKILL.md'),
      '---\ndescription: Parent override\n---\nParent body',
    );

    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      const config = await loadPreset('parent', {
        cacheDir: path.join(projectDir, 'cache'),
      });
      expect(config.skills?.['neutral-skill']?.description).toBe(
        'Parent override',
      );
      expect(config.skills?.['neutral-skill']?.content).toContain('Parent body');
    } finally {
      process.chdir(originalCwd);
    }
  });

  it.each([
    { ai: null, field: 'ai' },
    { ai: ['base'], field: 'ai' },
    { ai: { presets: 'base' }, field: 'ai.presets' },
    { ai: { presets: null }, field: 'ai.presets' },
    { ai: { presets: ['missing', '  '] }, field: 'ai.presets[1]' },
    { ai: { presets: [7] }, field: 'ai.presets[0]' },
  ])('rejects malformed nested metadata $ai before resolving dependencies', async ({ ai, field }) => {
    const baseDir = makeTempDir();
    try {
      for (const [name, metadata] of [['team', { presets: ['handoff'] }], ['handoff', ai]] as const) {
        const dir = path.join(baseDir, 'node_modules', 'jue-preset-' + name);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({ ai: metadata }));
      }
      await expect(loadPreset('team', { baseDir })).rejects.toThrow(
        'jue-preset-handoff/package.json#' + field,
      );
    } finally {
      fs.rmSync(baseDir, { recursive: true, force: true });
    }
  });

  it('fails explicitly on recursive Preset cycles', async () => {
    const projectDir = makeTempDir();
    const nodeModules = path.join(projectDir, 'node_modules');
    for (const [name, dependency] of [
      ['one', 'two'],
      ['two', 'one'],
    ]) {
      const packageDir = path.join(nodeModules, `jue-preset-${name}`);
      fs.mkdirSync(packageDir, { recursive: true });
      fs.writeFileSync(
        path.join(packageDir, 'package.json'),
        JSON.stringify({
          name: `jue-preset-${name}`,
          ai: { presets: [dependency] },
        }),
      );
    }
    const originalCwd = process.cwd();
    process.chdir(projectDir);
    try {
      await expect(loadPreset('one')).rejects.toThrow(
        'Preset dependency cycle detected',
      );
    } finally {
      process.chdir(originalCwd);
    }
  });
});

describe('Extension Capability composition', () => {
  it('composes a namespaced Workflow Capability through nested Presets', async () => {
    const root = makeTempDir();
    const base = path.join(root, 'node_modules', 'jue-preset-workflow-base');
    const team = path.join(root, 'node_modules', 'jue-preset-workflow-team');
    try {
      for (const [dir, id] of [[base, 'base'], [team, 'team']] as const) {
        fs.mkdirSync(path.join(dir, 'capability'), { recursive: true });
        fs.writeFileSync(path.join(dir, 'capability', 'data.json'), JSON.stringify({ id, trigger: 'schedule' }));
        fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
          name: path.basename(dir),
          version: '1.0.0',
          ai: {
            ...(dir === team ? { presets: ['workflow-base'] } : {}),
            capabilities: {
              dispatch: { source: 'file:./capability', type: 'workflow/dispatch' },
            },
          },
        }));
      }
      const registry = new CapabilityRegistry([{
        owner: 'workflow-extension@1.0.0',
        registration: {
          type: 'workflow/dispatch',
          version: '1.0.0',
          schema: { parse: value => value },
          load: async ({ sourceDir }) => JSON.parse(fs.readFileSync(path.join(sourceDir, 'data.json'), 'utf8')),
          merge: (_, right) => right,
        },
      }]);

      const resolved = await resolvePreset('workflow-team', { baseDir: root, registry });
      expect(resolved.extensions).toEqual({
        workflow: { dispatch: { id: 'team', trigger: 'schedule' } },
      });
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
