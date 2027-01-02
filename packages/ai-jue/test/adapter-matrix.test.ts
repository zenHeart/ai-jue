import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import claudeExtension from '../../ai-jue-adapter-claude/src/index';
import codexExtension from '../../ai-jue-adapter-codex/src/index';
import { read } from '../../ai-jue-adapter-codex/src/read';
import { write } from '../../ai-jue-adapter-codex/src/write';
import { parse as parseToml } from '@iarna/toml';
import { applyExtension } from './helpers/apply-extension';

const TEST_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-matrix-'));

describe('adapter contract matrix', () => {
  beforeEach(() => {
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
    fs.mkdirSync(TEST_DIR, { recursive: true });
  });

  afterEach(() => {
    if (fs.existsSync(TEST_DIR)) {
      fs.rmSync(TEST_DIR, { recursive: true, force: true });
    }
  });

  const project = { artifactRoot: TEST_DIR, scope: 'project', artifactKind: 'project' } as const;

  it('keeps scoped rules, command hints and unmanaged text stable on native read-back', async () => {
    fs.writeFileSync(path.join(TEST_DIR, 'AGENTS.md'), 'Local instructions.');
    await applyExtension(codexExtension, {
      rules: { docs: { globs: 'docs/**', alwaysApply: false, prompt: 'Keep links relative.' } },
      commands: { lint: { triggers: ['/lint'], content: 'Check the projected rule scope.' } },
    }, TEST_DIR);
    const doc = await read(project);
    expect(fs.readFileSync(path.join(TEST_DIR, 'AGENTS.md'), 'utf8')).toContain('Local instructions.');
    expect(doc.context?.global).toContain('Apply only when relevant (paths: docs/**)');
    expect(doc.skills?.['jue-command-lint']?.content).toContain('Source triggers: /lint');
    expect(await write(doc, project)).toEqual([]);
  });

  it('rejects unsafe rules, hidden commands and skill collisions before writing', async () => {
    const commands = { test: { prompt: 'Return the command marker.' } };
    for (const skills of [
      { 'jue-command-test': { content: 'Keep this.' } },
      { existing: { name: 'JUE-COMMAND-TEST', content: 'Keep this.' } },
    ]) await expect(write({ commands, skills }, project)).rejects.toThrow(/conflict/);
    await expect(write({ commands: { '../outside': commands.test } }, project)).rejects.toThrow(/safe ID/);
    await expect(write({ commands: { test: { ...commands.test, userInvocable: false } } }, project))
      .rejects.toThrow(/explicit/);
    await expect(write({ rules: { test: { prompt: '<!-- AI-JUE:END -->' } } }, project))
      .rejects.toThrow(/marker/);
    await expect(write({ commands }, { ...project, scope: 'user' })).rejects.toThrow(/user scope/);
    const plugin = await write({ commands }, { ...project, artifactKind: 'plugin' });
    expect(plugin.some(change => change.path.includes('jue-command-'))).toBe(false);
    expect(fs.readdirSync(TEST_DIR)).toEqual([]);
  });

  it('produces predictable outputs for shared canonical input', async () => {
    const config = {
      context: {
        global: 'Global context',
      },
      rules: {
        style: {
          description: 'Style guide',
          globs: ['src/**/*.ts'],
          alwaysApply: true,
          content: 'Use strict typing',
        },
      },
      skills: {
        review: {
          name: 'review',
          description: 'Read the attached role',
          prompt: 'Read references/protocol/roles/reviewer.md',
          references: {
            'protocol/roles/reviewer.md': '# Reviewer role',
          },
          assets: {
            'fixtures/sample.bin': {
              content: Buffer.from([0, 255, 10, 128]).toString('base64'),
              encoding: 'base64',
            },
          },
          files: {
            'search.md': 'Root sidecar',
          },
        },
      },
      commands: {
        test: { description: 'Check command projection', prompt: 'Return the projected command marker.', triggers: ['/test'] },
      },
      hooks: {
        PostToolUse: {
          script: 'npm test',
          matcher: 'Edit|Write',
          async: true,
          timeout: 30,
        },
      },
      mcp: {
        servers: {
          sqlite: {
            command: 'uvx',
            args: ['mcp-server-sqlite'],
            scope: 'project',
            autoApprove: ['read'],
          },
        },
      },
      tools: {
        codex: { approval_policy: 'on-request' },
        claude: { permissions: { allow: ['Read'] } },
      },
      agents: {
        reviewer: { description: 'Reviewer', prompt: 'Use the review skill to read the attached role.', skills: ['review'] },
      },
    };

    await applyExtension(codexExtension, config, TEST_DIR);
    await applyExtension(claudeExtension, config, TEST_DIR);

    const claude = fs.readFileSync(path.join(TEST_DIR, 'CLAUDE.md'), 'utf8');
    const agentsMd = fs.readFileSync(path.join(TEST_DIR, 'AGENTS.md'), 'utf8');
    const claudeSkill = fs.readFileSync(
      path.join(TEST_DIR, '.claude', 'skills', 'review', 'SKILL.md'),
      'utf8',
    );
    const claudeCommand = fs.readFileSync(
      path.join(TEST_DIR, '.claude', 'commands', 'test.md'),
      'utf8',
    );
    const claudeAgent = fs.readFileSync(
      path.join(TEST_DIR, '.claude', 'agents', 'reviewer.md'),
      'utf8',
    );
    const claudeSettings = JSON.parse(
      fs.readFileSync(path.join(TEST_DIR, '.claude', 'settings.json'), 'utf8'),
    );
    const claudeRule = fs.readFileSync(path.join(TEST_DIR, '.claude', 'rules', 'style.md'), 'utf8');
    const codexSkill = fs.readFileSync(
      path.join(TEST_DIR, '.agents', 'skills', 'review', 'SKILL.md'),
      'utf8',
    );
    const projected = path.join(TEST_DIR, '.agents/skills/jue-command-test');
    expect(agentsMd).toContain('Use strict typing');
    expect(agentsMd).toContain('src/**/*.ts');
    expect(fs.readFileSync(path.join(projected, 'SKILL.md'), 'utf8')).toContain('Return the projected command marker.');
    expect(fs.readFileSync(path.join(projected, 'agents/openai.yaml'), 'utf8'))
      .toContain('allow_implicit_invocation: false');
    const codexAgent = parseToml(
      fs.readFileSync(path.join(TEST_DIR, '.codex', 'agents', 'reviewer.toml'), 'utf8'),
    ) as any;
    // `tools.codex` remains target-private. MCP is projected into the same
    // TOML config file as Codex's native `[mcp_servers.*]` tables.
    const codexConfigPath = path.join(TEST_DIR, '.codex', 'config.toml');
    const codexConfig = fs.existsSync(codexConfigPath)
      ? (parseToml(fs.readFileSync(codexConfigPath, 'utf8')) as any)
      : {};
    const codexHooks = JSON.parse(
      fs.readFileSync(path.join(TEST_DIR, '.codex', 'hooks.json'), 'utf8'),
    );

    // Claude Code only ever reads CLAUDE.md natively (never AGENTS.md on its
    // own), so context.global is written directly into CLAUDE.md rather
    // than via a separate AGENTS.md + `@AGENTS.md` import.
    expect(claude).toContain('Global context');
    expect(codexSkill).toContain('Read references/protocol/roles/reviewer.md');
    expect(
      fs.readFileSync(
        path.join(TEST_DIR, '.agents', 'skills', 'review', 'search.md'),
        'utf8',
      ),
    ).toBe('Root sidecar');
    expect(codexAgent.developer_instructions).toBe('Use the review skill to read the attached role.');
    // tools.codex and mcp.servers are not projected for Codex project scope.
    expect(codexConfig.approval_policy).toBeUndefined();
    expect(codexConfig.mcp_servers).toBeUndefined();
    expect(codexHooks.hooks.PostToolUse[0].matcher).toBe('Edit|Write');
    expect(codexHooks.hooks.PostToolUse[0].hooks[0].command).toBe('npm test');
    expect(codexHooks.hooks.PostToolUse[0].hooks[0].timeout).toBe(30);
    // The new Codex Adapter passes `async` through to the inner hook
    // (same as Claude's `capabilities/hooks.ts` does). The legacy
    // `normalizeCodexHook` helper dropped it, which the JUE-301 honest
    // approach explicitly reverses.
    expect(codexHooks.hooks.PostToolUse[0].hooks[0].async).toBe(true);
    expect(claudeRule).toContain('Use strict typing');
    expect(claudeRule).toContain('paths:');
    // Only `globs` -> `paths` is a verified Claude Code rule frontmatter
    // rename (see packages/docs/agents/claude-code.md); `alwaysApply` has no
    // verified Claude-native equivalent, so it passes through unrenamed.
    expect(claudeRule).toContain('alwaysApply: true');
    expect(claudeSkill).toContain('Read references/protocol/roles/reviewer.md');
    expect(
      fs.readFileSync(
        path.join(TEST_DIR, '.claude', 'skills', 'review', 'search.md'),
        'utf8',
      ),
    ).toBe('Root sidecar');
    expect(
      fs.readFileSync(
        path.join(
          TEST_DIR,
          '.claude',
          'skills',
          'review',
          'references',
          'protocol',
          'roles',
          'reviewer.md',
        ),
        'utf8',
      ),
    ).toBe('# Reviewer role');
    expect(claudeCommand).toContain('Return the projected command marker.');
    expect(claudeAgent).toContain('Use the review skill to read the attached role.');
    expect(agentsMd).toContain('Global context');
    expect(claudeSettings.permissions.allow).toEqual(['Read']);
    expect(claudeSettings.hooks.PostToolUse[0].matcher).toBe('Edit|Write');
    expect(claudeSettings.hooks.PostToolUse[0].hooks[0].async).toBe(true);
  });
});

it("matches both published matrices to the composed Adapters and fresh project outputs", async () => {
  const { execFileSync } = await import("node:child_process");
  const timings = execFileSync(process.execPath, [path.resolve(__dirname, "../../../scripts/generate-capability-matrix.js")],
    { encoding: "utf8", timeout: 180000 });
  process.stdout.write(timings);
}, 185000);

it("rejects unsupported evidence claims in both matrix locales", async () => {
  const { execFileSync } = await import("node:child_process");
  execFileSync(process.execPath, ["--test", path.resolve(__dirname, "../../../scripts/matrix-evidence.test.js"),
    path.resolve(__dirname, "../../../scripts/matrix-contract-evidence.test.js"),
    path.resolve(__dirname, "../../../scripts/matrix-lifecycle-evidence.test.js"),
    path.resolve(__dirname, "../../../scripts/matrix-timing.test.js")],
    { encoding: "utf8", timeout: 5000 });
});
