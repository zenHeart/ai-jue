import type { CanonicalDocument, HookObject } from '../canonical-document';

/**
 * Matches one or more POSIX inline environment variable assignments before a
 * command (e.g. `FOO=bar cmd`, `FOO=1 BAR="a b" node hook.js`). On Windows
 * shells (PowerShell / cmd.exe), this syntax is invalid and can hang or fail
 * hook execution.
 */
const POSIX_INLINE_ENV_PREFIX = /^(?:[A-Z_][A-Z0-9_]*=(?:"[^"]*"|'[^']*'|\S+)\s+)+\S/;

const COMMAND_PREVIEW_LIMIT = 120;

export type HookDiagnosticCode = 'windows-posix-inline-env';

export interface WindowsPosixHookFinding {
  severity: 'warn';
  code: HookDiagnosticCode;
  target: string;
  event: string;
  index: number;
  command: string;
  /** Whether the target runtime natively supports `commandWindows`. */
  supportsCommandWindows: boolean;
  /** True when the hook declared `commandWindows` but the target runtime has no native field for it. */
  ignoredCommandWindows?: boolean;
  remediation: string;
}

export interface DiagnoseWindowsPosixHooksOptions {
  target: string;
  /** Target platform; defaults to `process.platform`. Findings are emitted only for `'win32'`. */
  platform?: NodeJS.Platform;
  /**
   * Whether the target runtime natively supports a `commandWindows` hook field
   * (e.g. `true` for Codex, `false` for Claude Code). Defaults to `true`.
   */
  supportsCommandWindows?: boolean;
}

export interface WarnWindowsPosixHooksOptions extends DiagnoseWindowsPosixHooksOptions {
  /** Active project/runtime output language (e.g. "en" | "zh") for warning text. */
  language?: string;
}

/**
 * Returns true when `command` begins with a POSIX inline environment variable
 * prefix such as `FOO=bar cmd` or `NODE_ENV=production node hook.js`.
 */
export function hasPosixInlineEnvPrefix(command: string): boolean {
  if (typeof command !== 'string') return false;
  return POSIX_INLINE_ENV_PREFIX.test(command.trimStart());
}

function normalizeHookEntries(
  value: string | HookObject | HookObject[],
): Array<{ script?: string; commandWindows?: string; type?: string }> {
  if (typeof value === 'string') {
    return [{ script: value }];
  }
  if (Array.isArray(value)) {
    return value;
  }
  if (value && typeof value === 'object') {
    return [value];
  }
  return [];
}

function clipCommandPreview(command: string): string {
  const singleLine = command.replace(/\s+/g, ' ').trim();
  return singleLine.length <= COMMAND_PREVIEW_LIMIT
    ? singleLine
    : `${singleLine.slice(0, COMMAND_PREVIEW_LIMIT - 3)}...`;
}

function resolveDiagnosticLanguage(contextLanguage?: string): 'zh' | 'en' {
  const raw =
    contextLanguage ||
    process.env.AI_JUE_LANG ||
    process.env.LANG ||
    process.env.LANGUAGE ||
    'en';
  return raw.trim().toLowerCase().startsWith('zh') ? 'zh' : 'en';
}

/**
 * Inspects Canonical hooks for POSIX inline environment variable prefixes when
 * targeting Windows (`win32`). Shared by Adapters so detection semantics stay
 * in one place (Core) instead of diverging per Adapter.
 */
export function diagnoseWindowsPosixHooks(
  hooks: CanonicalDocument['hooks'],
  options: DiagnoseWindowsPosixHooksOptions,
): WindowsPosixHookFinding[] {
  const platform = options.platform ?? process.platform;
  if (platform !== 'win32' || !hooks || typeof hooks !== 'object') {
    return [];
  }

  const supportsCommandWindows = options.supportsCommandWindows ?? true;
  const findings: WindowsPosixHookFinding[] = [];

  for (const [event, value] of Object.entries(hooks)) {
    const entries = normalizeHookEntries(value);
    entries.forEach((entry, index) => {
      if (entry.type !== undefined && entry.type !== 'command') {
        return;
      }
      if (typeof entry.script !== 'string' || !hasPosixInlineEnvPrefix(entry.script)) {
        return;
      }

      const hasCommandWindows =
        typeof entry.commandWindows === 'string' && entry.commandWindows.trim().length > 0;
      if (supportsCommandWindows && hasCommandWindows) {
        return;
      }

      const ignoredCommandWindows = !supportsCommandWindows && hasCommandWindows;
      const remediation = supportsCommandWindows
        ? 'Provide `commandWindows` with a Windows-compatible command, or remove the POSIX inline env prefix (e.g. use a cross-platform script or `cross-env`).'
        : ignoredCommandWindows
          ? `${options.target} has no native \`commandWindows\` hook field; \`command\` still uses a POSIX inline env prefix on Windows. Rewrite \`script\` as a cross-platform command (e.g. a Node script or \`cross-env\`).`
          : 'Remove the POSIX inline env prefix from `script` (e.g. use a cross-platform Node script or `cross-env`) to avoid hook failure/timeout on Windows.';

      findings.push({
        severity: 'warn',
        code: 'windows-posix-inline-env',
        target: options.target,
        event,
        index,
        command: clipCommandPreview(entry.script),
        supportsCommandWindows,
        ...(ignoredCommandWindows ? { ignoredCommandWindows: true } : {}),
        remediation,
      });
    });
  }

  return findings;
}

/** Formats a Windows POSIX inline-env hook finding for terminal warning output. */
export function formatWindowsPosixHookWarning(
  finding: WindowsPosixHookFinding,
  language?: string,
): string {
  const lang = resolveDiagnosticLanguage(language);
  const location = finding.index > 0 ? `${finding.event}[${finding.index}]` : finding.event;
  if (lang === 'zh') {
    const hint = finding.ignoredCommandWindows
      ? `${finding.target} 原生 Hook 无 \`commandWindows\` 字段，Windows 仍会执行含 POSIX 内联环境变量前缀的 \`command\`；请改用跨平台脚本或 \`cross-env\`。`
      : finding.supportsCommandWindows
        ? '请补充 `commandWindows`（Windows 专用命令），或改用跨平台脚本 / `cross-env` 避免 Windows 执行超时或失败。'
        : '请移除 `script` 中的 POSIX 内联环境变量前缀（改用跨平台脚本或 `cross-env`），避免 Windows 下 Hook 超时或死锁。';
    return (
      `[ai-jue] (${finding.code}) ${finding.target} Hook "${location}" 在 Windows 下包含 POSIX 内联环境变量前缀` +
      `（"${finding.command}"）：${hint}`
    );
  }
  return (
    `[ai-jue] (${finding.code}) ${finding.target} hook "${location}" uses a POSIX inline env prefix on Windows` +
    ` ("${finding.command}"): ${finding.remediation}`
  );
}

/**
 * Runs Windows POSIX hook diagnostics and emits non-blocking warnings through
 * the Adapter `console.warn` channel. Never throws or blocks Artifact writes.
 */
export function warnWindowsPosixHooks(
  hooks: CanonicalDocument['hooks'],
  options: WarnWindowsPosixHooksOptions,
): WindowsPosixHookFinding[] {
  const findings = diagnoseWindowsPosixHooks(hooks, options);
  for (const finding of findings) {
    console.warn(formatWindowsPosixHookWarning(finding, options.language));
  }
  return findings;
}
