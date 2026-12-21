import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  diagnoseWindowsPosixHooks,
  formatWindowsPosixHookWarning,
  hasPosixInlineEnvPrefix,
  warnWindowsPosixHooks,
} from '../src/diagnostics/hook-windows-posix';

const originalPlatform = process.platform;
const originalAiJueLang = process.env.AI_JUE_LANG;
const originalLang = process.env.LANG;

function setProcessPlatform(platform: NodeJS.Platform): void {
  Object.defineProperty(process, 'platform', {
    value: platform,
    configurable: true,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  setProcessPlatform(originalPlatform);
  if (originalAiJueLang === undefined) delete process.env.AI_JUE_LANG;
  else process.env.AI_JUE_LANG = originalAiJueLang;
  if (originalLang === undefined) delete process.env.LANG;
  else process.env.LANG = originalLang;
});

describe('hasPosixInlineEnvPrefix', () => {
  it.each([
    'FOO=bar cmd',
    '  NODE_ENV=production node hook.js',
    'FOO=1 BAR=2 ./check.sh',
    'FOO="hello world" node hook.js',
    "FOO='hello world' node hook.js",
    'HTTP2_DEBUG=1 node hook.js',
    '_PRIVATE=true ./run.sh',
  ])('detects POSIX inline env prefix in %j', (command) => {
    expect(hasPosixInlineEnvPrefix(command)).toBe(true);
  });

  it.each([
    'echo hook',
    'npm test',
    'echo FOO=bar',
    'node -e "FOO=bar"',
    'cross-env FOO=bar node hook.js',
    'cmd /c "set FOO=bar && node hook.js"',
    'powershell -NoProfile -Command "$env:FOO=\'bar\'; node hook.js"',
    'FOO=bar',
    'C:\\foo=bar\\tool.exe arg',
    '',
  ])('does not flag non-POSIX-prefix command %j', (command) => {
    expect(hasPosixInlineEnvPrefix(command)).toBe(false);
  });
});

describe('diagnoseWindowsPosixHooks', () => {
  it('checks the Windows override itself and keeps command values out of diagnostics', () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const findings = warnWindowsPosixHooks({
      PreToolUse: { script: 'node check.js', commandWindows: 'MODE="sample value" node check.js hidden-argument' },
    }, { platform: 'win32', target: 'codex' });
    expect(findings).toHaveLength(1);
    expect(warning).toHaveBeenCalledTimes(1);
    expect(JSON.stringify([findings, warning.mock.calls])).not.toMatch(/sample value|hidden-argument/);
  });

  it('withholds inline values and arguments in both languages', () => {
    const [finding] = diagnoseWindowsPosixHooks(
      { PostToolUse: 'MODE="sample value" node check.js hidden-argument' },
      { platform: 'win32', target: 'codex' },
    );
    for (const language of ['zh', 'en']) {
      const message = formatWindowsPosixHookWarning(finding, language);
      expect(message).toContain('PostToolUse');
      expect(message).not.toMatch(/sample value|hidden-argument/);
    }
    expect(JSON.stringify(finding)).not.toMatch(/sample value|hidden-argument/);
  });

  it('flags POSIX inline env hooks without commandWindows on win32 (including string and array entries)', () => {
    const findings = diagnoseWindowsPosixHooks(
      {
        PreToolUse: {
          matcher: 'Bash',
          type: 'command',
          script: 'FOO=bar node hook.js',
        },
        PostToolUse: [
          {
            type: 'command',
            script: 'echo safe',
          },
          {
            type: 'command',
            script: 'NODE_ENV=test ./lint.sh',
          },
        ],
        SessionStart: 'DEBUG=1 ./init.sh',
      },
      {
        target: 'codex',
        platform: 'win32',
        supportsCommandWindows: true,
      },
    );

    expect(findings).toHaveLength(3);
    expect(findings[0]).toMatchObject({
      severity: 'warn',
      code: 'windows-posix-inline-env',
      target: 'codex',
      event: 'PreToolUse',
      index: 0,
      command: '[redacted]',
      supportsCommandWindows: true,
    });
    expect(findings[1]).toMatchObject({
      event: 'PostToolUse',
      index: 1,
      command: '[redacted]',
    });
    expect(findings[2]).toMatchObject({
      event: 'SessionStart',
      index: 0,
      command: '[redacted]',
    });
  });

  it('does not warn when commandWindows is provided and the target supports it', () => {
    const findings = diagnoseWindowsPosixHooks(
      {
        PreToolUse: {
          type: 'command',
          script: 'FOO=bar ./check.sh',
          commandWindows: 'powershell -NoProfile -File .\\check.ps1',
        },
      },
      {
        target: 'codex',
        platform: 'win32',
        supportsCommandWindows: true,
      },
    );

    expect(findings).toEqual([]);
  });

  it('still warns when commandWindows is blank whitespace', () => {
    const findings = diagnoseWindowsPosixHooks(
      {
        PreToolUse: {
          type: 'command',
          script: 'FOO=bar ./check.sh',
          commandWindows: '   ',
        },
      },
      {
        target: 'codex',
        platform: 'win32',
        supportsCommandWindows: true,
      },
    );

    expect(findings).toHaveLength(1);
  });

  it('still warns for targets without native commandWindows even if Canonical provides one', () => {
    const findings = diagnoseWindowsPosixHooks(
      {
        PreToolUse: {
          type: 'command',
          script: 'FOO=bar ./check.sh',
          commandWindows: 'powershell -NoProfile -File .\\check.ps1',
        },
      },
      {
        target: 'claude-code',
        platform: 'win32',
        supportsCommandWindows: false,
      },
    );

    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      target: 'claude-code',
      supportsCommandWindows: false,
      ignoredCommandWindows: true,
    });
    expect(findings[0]?.remediation).toContain('no native `commandWindows`');
  });

  it('defaults platform detection to process.platform', () => {
    setProcessPlatform('win32');
    const winFindings = diagnoseWindowsPosixHooks(
      { PreToolUse: { script: 'FOO=bar cmd' } },
      { target: 'codex' },
    );
    expect(winFindings).toHaveLength(1);

    setProcessPlatform('linux');
    const linuxFindings = diagnoseWindowsPosixHooks(
      { PreToolUse: { script: 'FOO=bar cmd' } },
      { target: 'codex' },
    );
    expect(linuxFindings).toEqual([]);
  });

  it('skips non-command hook types such as prompt hooks', () => {
    const findings = diagnoseWindowsPosixHooks(
      {
        PreToolUse: {
          type: 'prompt',
          script: 'FOO=bar summarize the command',
        },
      },
      {
        target: 'claude-code',
        platform: 'win32',
        supportsCommandWindows: false,
      },
    );

    expect(findings).toEqual([]);
  });
});

describe('warnWindowsPosixHooks', () => {
  it('emits localized warnings via console.warn without throwing', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const enFindings = warnWindowsPosixHooks(
      { PreToolUse: { script: 'FOO=bar node hook.js' } },
      { target: 'codex', platform: 'win32', language: 'en', supportsCommandWindows: true },
    );
    expect(enFindings).toHaveLength(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain('windows-posix-inline-env');
    expect(String(warnSpy.mock.calls[0]?.[0])).toContain('commandWindows');
    expect(String(warnSpy.mock.calls[0]?.[0])).not.toMatch(/[\u3400-\u9fff]/);

    const zhMessage = formatWindowsPosixHookWarning(enFindings[0]!, 'zh');
    expect(zhMessage).toContain('windows-posix-inline-env');
    expect(zhMessage).toContain('POSIX 内联环境变量前缀');
    expect(zhMessage).toContain('commandWindows');
  });
});
