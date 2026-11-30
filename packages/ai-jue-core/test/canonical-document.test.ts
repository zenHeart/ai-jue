import { describe, expect, it } from 'vitest';
<<<<<<< HEAD
import {
  CanonicalDocumentSchema,
  HookObjectSchema,
  toCanonicalDocument,
  type HookObject,
} from '../src/canonical-document';
=======
import { CanonicalDocumentSchema, toCanonicalDocument } from '../src/canonical-document';
import { CapabilityRegistry } from '../src/capability-registry';
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

describe('toCanonicalDocument', () => {
  it('keeps only context and the six atomic Capabilities', () => {
    const merged = {
      context: { global: 'Project-specific constraints.' },
      rules: { style: { content: 'Use tabs.' } },
      commands: { build: { prompt: 'Build the project.' } },
      skills: { review: { content: 'Review the diff.' } },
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
    ['cron', { 'demo-job': { schedule: '0 12 * * *' } }],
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

<<<<<<< HEAD
  it('rejects literal credentials in mcp.servers at the Canonical boundary', () => {
    expect(() =>
      toCanonicalDocument({
        mcp: {
          servers: {
            leakedEnv: { command: 'node', env: { API_KEY: 'sk-live-secret123' } },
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
              headers: { Authorization: 'Bearer sk-live-secret123' },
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
              args: ['--api-key=sk-live-secret123'],
            },
          },
        },
      }),
    ).toThrow('args[0] contains a literal credential');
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
=======
  it('requires and validates the frozen registry for Extension values', () => {
    const extensionValues = { demo: { widget: { enabled: true } } };
    expect(() => toCanonicalDocument({}, extensionValues)).toThrow('frozen registry');
    const registry = new CapabilityRegistry([{
      owner: 'demo@1.0.0',
      registration: {
        type: 'demo/widget',
        version: '1.0.0',
        schema: { parse: (value: unknown) => value },
        load: async () => extensionValues.demo.widget,
        merge: (_left: unknown, right: unknown) => right,
      },
    }]);
    expect(toCanonicalDocument({}, extensionValues, registry).extensions).toEqual(extensionValues);
  });

  it('accepts platform-specific hook commands and requires at least one command', () => {
    expect(toCanonicalDocument({
      hooks: {
        crossPlatform: {
          script: 'FOO=bar node hook.js',
          scriptWindows: '$env:FOO="bar"; node hook.js',
        },
      },
    }).hooks?.crossPlatform).toEqual({
      script: 'FOO=bar node hook.js',
      scriptWindows: '$env:FOO="bar"; node hook.js',
    });
    expect(() => toCanonicalDocument({ hooks: { empty: {} } })).toThrow(
      'script or scriptWindows',
    );
  });

  it('accepts remote MCP endpoints and rejects servers without a command or url', () => {
    expect(toCanonicalDocument({
      mcp: {
        servers: {
          remote: {
            url: '${env:MCP_URL}',
            headers: { Authorization: '${env:MCP_TOKEN}' },
          },
        },
      },
    }).mcp?.servers.remote).toEqual({
      url: '${env:MCP_URL}',
      headers: { Authorization: '${env:MCP_TOKEN}' },
    });
    expect(() => toCanonicalDocument({
      mcp: { servers: { empty: { args: ['server.js'] } } },
    })).toThrow('command or url');
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  });
});
