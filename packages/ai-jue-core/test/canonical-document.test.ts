import { describe, expect, it } from 'vitest';
import {
  CanonicalDocumentSchema,
  HookObjectSchema,
  HookSchema,
  toCanonicalDocument,
  type HookObject,
} from '../src/canonical-document';

describe('toCanonicalDocument', () => {
  it('defaults skill metadata once without leaking body text or mutating sources', () => {
    const input = { skills: {
      deploy: { prompt: 'private body' },
      review: { name: 'explicit', description: '  ', content: 'check', references: { 'a.md': 'one' } },
      named: { description: 'When requested', content: 'check' },
    } };
    const result = toCanonicalDocument(input);
    expect(result.skills).toEqual({
      deploy: { name: 'deploy', description: 'Run the deploy skill.', prompt: 'private body' },
      review: { ...input.skills.review, description: 'Run the review skill.' },
      named: { ...input.skills.named, name: 'named' },
    });
    expect(input.skills.deploy).not.toHaveProperty('name');
    expect(toCanonicalDocument(result)).toEqual(result);
  });

  it('keeps only context and the six atomic Capabilities', () => {
    const merged = {
      context: { global: 'Project-specific constraints.' },
      rules: { style: { content: 'Use tabs.' } },
      commands: { build: { prompt: 'Build the project.' } },
      skills: { review: { name: 'review', description: 'Check changes', content: 'Review the diff.' } },
      agents: { planner: { content: 'Plan the work.' } },
      hooks: { onSave: 'echo saved' },
      mcp: { servers: { local: { command: 'node', args: ['server.js'] } } },
    };

    const canonical = toCanonicalDocument(merged);

    expect(canonical).toEqual(merged);
  });

  it.each([
    ['presets', ['base']],
    ['preset', 'base'],
    ['extends', { rules: './extra.md' }],
    ['capabilities', { review: { source: 'file:./review', type: 'skill' } }],
    ['extensions', ['jue-extension-openclaw']],
    ['tools', { claude: { hooksNote: 'target-private' } }],
    ['language', 'zh'],
    ['prompts', { legacy: { content: 'old field' } }],
  ])('never lets ProjectConfig-only field "%s" reach the Canonical output', (key, value) => {
    const merged: Record<string, unknown> = {
      context: { global: 'kept' },
      [key]: value,
    };

    const canonical = toCanonicalDocument(merged);

    expect(canonical).not.toHaveProperty(key);
    expect(canonical).toEqual({ context: { global: 'kept' } });
  });

  it('rejects a top-level field outside the closed Canonical key set', () => {
    expect(() => CanonicalDocumentSchema.parse({ tools: {} })).toThrow();
    expect(() =>
      CanonicalDocumentSchema.parse({
        cron: {
          'demo-job': { name: 'demo', prompt: 'echo demo', schedule: '0 12 * * *' },
        },
      }),
    ).toThrow();
  });

  it('strips top-level cron in toCanonicalDocument because cron is Hermes-private under tools.hermes', () => {
    const canonical = toCanonicalDocument({
      context: { global: 'kept' },
      cron: {
        'demo-job': {
          name: 'demo-fixture-job',
          prompt: 'echo demo',
          schedule: '0 12 * * *',
          enabled: true,
        },
      },
    });

    expect(canonical).not.toHaveProperty('cron');
    expect(canonical).toEqual({ context: { global: 'kept' } });
  });

  it('produces an empty document for an empty config', () => {
    expect(toCanonicalDocument({})).toEqual({});
  });

  it('rejects literal credentials in mcp.servers at the Canonical boundary', () => {
    expect(() =>
      toCanonicalDocument({
        mcp: {
          servers: {
            leakedEnv: { command: 'node', env: { API_KEY: 'sk-live-test-fixture' } },
          },
        },
      }),
    ).toThrow('must reference a runtime environment variable');

    expect(() =>
      toCanonicalDocument({
        mcp: {
          servers: {
            leakedHeader: {
              command: 'node',
              headers: { Authorization: 'Bearer sk-live-test-fixture' },
            },
          },
        },
      }),
    ).toThrow('header Authorization contains a literal credential');

    expect(() =>
      toCanonicalDocument({
        mcp: {
          servers: {
            leakedArg: {
              command: 'node',
              args: ['--api-key=sk-live-test-fixture'],
            },
          },
        },
      }),
    ).toThrow('args[0] contains a literal credential');
  });

  it.each([
    ['context', { context: { global: "const token = 'sk-live-test-fixture';" } }],
    ['rules', { rules: { style: { content: "const token = 'sk-live-test-fixture';" } } }],
    ['commands', { commands: { build: { prompt: "const token = 'sk-live-test-fixture';" } } }],
    ['skills', { skills: { demo: { content: "const token = 'sk-live-test-fixture';" } } }],
    ['agents', { agents: { helper: { content: "const token = 'sk-live-test-fixture';" } } }],
    ['hooks', { hooks: { PreToolUse: "echo 'sk-live-test-fixture'" } }],
  ])('rejects literal credentials in %s at the Canonical boundary', (_section, config) => {
    expect(() => toCanonicalDocument(config)).toThrow('Canonical document.');
  });

  it('rejects literal credentials in Skill support files at the Canonical boundary', () => {
    expect(() =>
      toCanonicalDocument({
        skills: {
          demo: {
            content: 'Demo body',
            references: { 'guide.md': 'sk-live-test-fixture' },
          },
        },
      }),
    ).toThrow('Canonical document.skills.demo.references.guide.md contains a literal credential');
  });

  it('accepts placeholder credential references in mcp.servers', () => {
    const canonical = toCanonicalDocument({
      mcp: {
        servers: {
          safe: {
            command: 'npx',
            args: ['-y', 'mcp-remote', 'https://mcp.example.com', '--header', 'Authorization: Bearer ${API_TOKEN}'],
            env: { API_KEY: '${API_KEY}', CFG: '${user_config.CFG}' },
            headers: { Authorization: 'Bearer ${API_TOKEN}', 'X-API-Key': '${user_config.API_KEY}' },
          },
        },
      },
    });
    expect(canonical.mcp?.servers?.safe?.command).toBe('npx');
  });

  it('preserves optional commandWindows on single and array hook objects while keeping older hooks valid', () => {
    const singleHook: HookObject = {
      script: 'FOO=bar ./scripts/check.sh',
      commandWindows: 'powershell -NoProfile -File .\\scripts\\check.ps1',
      matcher: 'Bash',
      type: 'command',
      async: true,
      timeout: 30,
    };

    const canonical = toCanonicalDocument({
      hooks: {
        PreToolUse: singleHook,
        PostToolUse: [
          {
            script: 'NODE_ENV=test npm run lint',
            commandWindows: 'cmd /c "set NODE_ENV=test && npm run lint"',
            matcher: 'Write',
            type: 'command',
          },
          {
            script: 'echo done',
            type: 'command',
          },
        ],
        SessionStart: 'echo started',
      },
    });

    expect(canonical.hooks?.PreToolUse).toEqual(singleHook);
    expect(canonical.hooks?.PostToolUse).toEqual([
      {
        script: 'NODE_ENV=test npm run lint',
        commandWindows: 'cmd /c "set NODE_ENV=test && npm run lint"',
        matcher: 'Write',
        type: 'command',
      },
      {
        script: 'echo done',
        type: 'command',
      },
    ]);
    expect(canonical.hooks?.SessionStart).toBe('echo started');
    expect(HookObjectSchema.parse({ script: 'echo ok' })).toEqual({ script: 'echo ok' });
  });

  it('rejects non-string commandWindows values in HookObjectSchema', () => {
    expect(() =>
      HookObjectSchema.parse({
        script: 'echo ok',
        commandWindows: 123,
      }),
    ).toThrow();
  });

  it('keeps the public HookObjectSchema as a composable ZodObject', () => {
    expect(HookObjectSchema).toHaveProperty('shape');
    expect(typeof (HookObjectSchema as { extend?: unknown }).extend).toBe('function');
  });

  it('accepts identical scriptWindows and commandWindows values', () => {
    expect(HookSchema.parse({
      script: 'echo ok',
      scriptWindows: 'cmd /c echo windows',
      commandWindows: 'cmd /c echo windows',
    })).toEqual({
      script: 'echo ok',
      commandWindows: 'cmd /c echo windows',
    });
  });

  it('normalizes the legacy scriptWindows input to commandWindows', () => {
    expect(HookSchema.parse({
      script: 'FOO=bar ./scripts/check.sh',
      scriptWindows: 'powershell -NoProfile -File .\\scripts\\check.ps1',
    })).toEqual({
      script: 'FOO=bar ./scripts/check.sh',
      commandWindows: 'powershell -NoProfile -File .\\scripts\\check.ps1',
    });
  });

  it('rejects conflicting scriptWindows and commandWindows values', () => {
    expect(() => HookSchema.parse({
      script: 'echo ok',
      scriptWindows: 'cmd /c echo windows',
      commandWindows: 'powershell -Command echo windows',
    })).toThrow(/must match/);
  });
});
