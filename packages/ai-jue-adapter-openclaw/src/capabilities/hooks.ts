import fs from "fs";
import path from "path";
import vm from "vm";
import { createHash } from "crypto";
import * as yaml from "js-yaml";
import type { ArtifactChange, CapabilityMapping } from "ai-jue-core";

const SAFE_NAME = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const SHELL_HOOK_HEADER = "// ai-jue:openclaw-shell-hook v1";
const JS_HANDLER_TYPES = new Set(["handler", "module", "javascript", "js"]);
const CJS_EXPORT_PATTERN = /(?:^|[\n;])\s*(?:module\.exports\s*=|exports\.(?:default|handler)\s*=)/m;
const ESM_EXPORT_PATTERN = /(?:^|[\n;])\s*export\s+default\b/m;

interface ShellHookCommandSpec {
  command: string;
  commandWindows?: string;
  timeout?: number;
}

function assertSafeName(name: string): void {
  if (!SAFE_NAME.test(name)) {
    throw new Error(`OpenClaw hook name must be a safe single path segment: ${name}`);
  }
}

function sha256(s: string | Buffer): string {
  return createHash("sha256").update(s).digest("hex");
}

function serializeHookCommands(specs: ShellHookCommandSpec[]): string {
  return JSON.stringify(specs, null, 2)
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/**
 * Renders a valid CommonJS OpenClaw `handler.js` wrapper for Canonical shell
 * command hooks. Uses Node's `child_process.spawn` with `shell: true`, forwards
 * the serialized OpenClaw event over stdin (and `OPENCLAW_HOOK_EVENT` when
 * available), appends trimmed stdout to `event.messages` when present, enforces
 * optional timeout (seconds → ms), and surfaces non-zero exits as rejections.
 */
function renderShellHookHandler(specs: ShellHookCommandSpec[]): string {
  const serialized = serializeHookCommands(specs);
  return [
    SHELL_HOOK_HEADER,
    'const { spawn } = require("child_process");',
    "",
    `const HOOK_COMMANDS = ${serialized};`,
    "",
    "function runCommand(spec, event) {",
    "  const command =",
    '    process.platform === "win32" && typeof spec.commandWindows === "string"',
    "      ? spec.commandWindows",
    "      : spec.command;",
    "  if (!command.trim()) return Promise.resolve();",
    "  return new Promise((resolve, reject) => {",
    "    const options = {",
    "      shell: true,",
    '      stdio: ["pipe", "pipe", "pipe"],',
    "      env: {",
    "        ...process.env,",
    '        ...(event && typeof event.type === "string"',
    "          ? { OPENCLAW_HOOK_EVENT: event.type }",
    "          : {}),",
    "      },",
    "    };",
    '    if (typeof spec.timeout === "number" && spec.timeout > 0) {',
    "      options.timeout = spec.timeout * 1000;",
    "    }",
    "    const child = spawn(command, options);",
    '    let stdout = "";',
    '    let stderr = "";',
    '    child.stdout.on("data", (chunk) => {',
    '      stdout += chunk.toString("utf8");',
    "    });",
    '    child.stderr.on("data", (chunk) => {',
    '      stderr += chunk.toString("utf8");',
    "    });",
    '    child.stdin.on("error", () => {});',
    "    try {",
    '      const payload = event === undefined ? "{}" : JSON.stringify(event);',
    "      child.stdin.end(payload);",
    "    } catch {",
    '      child.stdin.end("{}");',
    "    }",
    '    child.on("error", reject);',
    '    child.on("close", (code, signal) => {',
    "      const output = stdout.trim();",
    "      if (output && event && Array.isArray(event.messages)) {",
    "        event.messages.push(output);",
    "      }",
    "      if (code === 0) {",
    "        resolve();",
    "      } else {",
    "        const detail =",
    "          stderr.trim() || (signal ? `signal ${signal}` : `exit code ${code}`);",
    "        reject(new Error(`OpenClaw hook command failed (${detail})`));",
    "      }",
    "    });",
    "  });",
    "}",
    "",
    "module.exports = async function handler(event) {",
    "  for (const spec of HOOK_COMMANDS) {",
    "    await runCommand(spec, event);",
    "  }",
    "};",
    "",
  ].join("\n");
}

/**
 * Unwraps an unmodified Jue-generated shell-hook `handler.js` back into its
 * original Canonical command specs. Re-renders and compares byte-for-byte so
 * any hand-edited `handler.js` falls back to native JS handler preservation.
 */
function parseShellHookHandler(source: string): ShellHookCommandSpec[] | null {
  const normalized = source.replace(/\r\n/g, "\n");
  if (!normalized.startsWith(`${SHELL_HOOK_HEADER}\n`)) return null;
  const startToken = "const HOOK_COMMANDS = ";
  const startIdx = normalized.indexOf(startToken);
  if (startIdx === -1) return null;
  const jsonStart = startIdx + startToken.length;
  const endMarker = "\n];\n";
  const endIdx = normalized.indexOf(endMarker, jsonStart);
  if (endIdx === -1) return null;
  const jsonLiteral = normalized.slice(jsonStart, endIdx + 2);
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonLiteral);
  } catch {
    return null;
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return null;
  const specs: ShellHookCommandSpec[] = [];
  for (const item of parsed) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    const record = item as Record<string, unknown>;
    if (typeof record.command !== "string") return null;
    const spec: ShellHookCommandSpec = { command: record.command };
    if (record.commandWindows !== undefined) {
      if (typeof record.commandWindows !== "string") return null;
      spec.commandWindows = record.commandWindows;
    }
    if (record.timeout !== undefined) {
      if (typeof record.timeout !== "number" || !Number.isInteger(record.timeout) || record.timeout <= 0) {
        return null;
      }
      spec.timeout = record.timeout;
    }
    specs.push(spec);
  }
  if (renderShellHookHandler(specs) !== normalized) return null;
  return specs;
}

/**
 * Checks whether `source` is already a syntactically valid JS handler module
 * (CommonJS `module.exports` / `exports.default` / `exports.handler`, or ESM
 * `export default`) without executing it. Shell commands such as `npm test` or
 * `export FOO=bar && npm test` fail either the export pattern or JS parsing.
 */
function isJsHandlerModule(source: string): boolean {
  if (CJS_EXPORT_PATTERN.test(source)) {
    try {
      new vm.Script(`(function (exports, require, module, __filename, __dirname) {\n${source}\n})`);
      return true;
    } catch {
      return false;
    }
  }
  if (ESM_EXPORT_PATTERN.test(source)) {
    try {
      const asCjs = source.replace(/\bexport\s+default\b/, "module.exports =");
      new vm.Script(`(function (exports, require, module, __filename, __dirname) {\n${asCjs}\n})`);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

function isRawJsHandlerEntry(entry: Record<string, unknown>, script: string): boolean {
  if (typeof entry.type === "string" && JS_HANDLER_TYPES.has(entry.type.toLowerCase())) {
    return true;
  }
  return isJsHandlerModule(script);
}

function normalizeHookEntries(rawEntry: unknown): Array<Record<string, unknown>> {
  if (typeof rawEntry === "string") {
    return [{ script: rawEntry, type: "command" }];
  }
  if (Array.isArray(rawEntry)) {
    return rawEntry
      .map((item) =>
        typeof item === "string"
          ? { script: item, type: "command" }
          : item && typeof item === "object"
            ? (item as Record<string, unknown>)
            : null,
      )
      .filter((item): item is Record<string, unknown> => item !== null);
  }
  if (rawEntry && typeof rawEntry === "object") {
    return [rawEntry as Record<string, unknown>];
  }
  return [];
}

function toShellCommandSpec(entry: Record<string, unknown>): ShellHookCommandSpec {
  const spec: ShellHookCommandSpec = {
    command: typeof entry.script === "string" ? entry.script : "",
  };
  if (typeof entry.commandWindows === "string") {
    spec.commandWindows = entry.commandWindows;
  }
  if (typeof entry.timeout === "number" && Number.isInteger(entry.timeout) && entry.timeout > 0) {
    spec.timeout = entry.timeout;
  }
  return spec;
}

/**
 * OpenClaw hooks live at `<workspace>/hooks/<name>/HOOK.md` + `handler.js`
 * (verified by reading `~/.openclaw/workspace-jue-probe/hooks/jue-probe-hook/HOOK.md`
 * and `handler.js`). The shared `directoryPerItem` factory assumes a main
 * file plus a `files/` or `references/` bundle directory; OpenClaw keeps
 * `handler.js` as a SIBLING of `HOOK.md` in the same directory, not under
 * `files/`. Writing back to `files/handler.js` would change the runtime
 * layout (the JUE-302 honest-preservation principle forbids silently
 * reshaping the target), so hand-write the mapping.
 *
 * Canonical shape: each hook entry has a Canonical `script` field
 * (OpenClaw's `metadata.openclaw.events` flattened as the record key, and
 * the union of all events' `script` values as the script). The
 * OpenClaw-specific `metadata` block is preserved as a passthrough
 * field (Claude's `mergeStrategy` / Codex's `appMetadata` follow the
 * same pattern).
 */
function parseFrontmatter(text: string): { body: string; data: Record<string, unknown> } {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { body: text, data: {} };
  // Use the real YAML parser (js-yaml is already an ai-jue-core
  // dependency) so nested structures like `metadata.openclaw.events`
  // round-trip correctly. A hand-rolled top-level-only parser would lose
  // them. Strip the leading whitespace that the regex captures from
  // after the closing `---` so the body round-trips symmetrically
  // with how the write side renders it (no leading newline).
  const parsed = yaml.load(match[1]) as Record<string, unknown> | null | undefined;
  return {
    body: match[2].replace(/^\r?\n/, ""),
    data: parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : {},
  };
}

function renderFrontmatter(data: Record<string, unknown>): string {
  // Use the real YAML serializer to round-trip nested structures
  // (metadata.openclaw.events) verbatim. yaml.dump with noRefs gives us
  // plain block-style output, which is what OpenClaw's HOOK.md convention
  // uses.
  return `---\n${yaml.dump(data, { lineWidth: -1, noRefs: true }).trimEnd()}\n---\n`;
}

export function hooks(): CapabilityMapping<Record<string, unknown>> {
  return {
    read(root) {
      const dir = path.join(root, "hooks");
      if (!fs.existsSync(dir)) return undefined;
      const result: Record<string, unknown> = {};
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const name = entry.name;
        assertSafeName(name);
        const hookDir = path.join(dir, name);
        const mdPath = path.join(hookDir, "HOOK.md");
        if (!fs.existsSync(mdPath)) continue;
        const { body, data } = parseFrontmatter(fs.readFileSync(mdPath, "utf8"));
        const meta = (data.metadata as Record<string, unknown> | undefined) ?? {};
        const openclawMeta = (meta.openclaw as Record<string, unknown> | undefined) ?? {};
        const events = Array.isArray(openclawMeta.events)
          ? (openclawMeta.events as unknown[]).map(String)
          : [];
        const handlerPath = path.join(hookDir, "handler.js");
        const handlerSource = fs.existsSync(handlerPath)
          ? fs.readFileSync(handlerPath, "utf8")
          : "";
        const shellSpecs = parseShellHookHandler(handlerSource);
        const baseMeta = {
          matcher: "*",
          // OpenClaw-specific passthrough: name, description, emoji,
          // hookKey — Jue does not own these, so keep them on the
          // Canonical entry as opaque passthrough (an Adapter must
          // never invent target-only semantics).
          name,
          description: typeof data.description === "string" ? data.description : undefined,
          openclaw: openclawMeta,
          // Body of HOOK.md is preserved verbatim (per unmanaged-content
          // preservation principle; the Jue Adapter never modifies
          // target-private prose).
          body,
        };
        const canonicalValue = shellSpecs
          ? (() => {
              const entries = shellSpecs.map((spec) => ({
                ...baseMeta,
                type: "command",
                script: spec.command,
                ...(spec.commandWindows !== undefined ? { commandWindows: spec.commandWindows } : {}),
                ...(spec.timeout !== undefined ? { timeout: spec.timeout } : {}),
              }));
              return entries.length === 1 ? entries[0] : entries;
            })()
          : {
              ...baseMeta,
              type: "handler",
              script: handlerSource,
            };
        for (const event of events) {
          result[event] = canonicalValue;
        }
        // No `events` declared in HOOK.md — the hook is not invocable
        // from a Canonical standpoint. Surface it under a synthetic
        // event key so the entry still survives a round-trip (otherwise
        // we'd silently lose hooks without `metadata.openclaw.events`,
        // which would be a real data loss).
        if (events.length === 0) {
          result[`${name}::__no-events`] = canonicalValue;
        }
      }
      return Object.keys(result).length > 0 ? result : undefined;
    },
    write(root, value, target): ArtifactChange[] {
      const hooks = (value ?? {}) as Record<string, unknown>;
      const dir = path.join(root, "hooks");
      const changes: ArtifactChange[] = [];
      // Group Canonical entries by hook name (so all events of one hook
      // become one directory with one HOOK.md + one handler.js).
      const byHook = new Map<
        string,
        Array<{ event: string; entries: Array<Record<string, unknown>> }>
      >();
      for (const [event, rawEntry] of Object.entries(hooks)) {
        const entries = normalizeHookEntries(rawEntry);
        const firstEntry = entries[0] ?? {};
        const name =
          (typeof firstEntry.name === "string" && firstEntry.name) ||
          `${event.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        if (!byHook.has(name)) byHook.set(name, []);
        byHook.get(name)!.push({ event, entries });
      }
      for (const [name, group] of byHook) {
        assertSafeName(name);
        const hookDir = path.join(dir, name);
        const firstEntries = group[0].entries;
        const first = firstEntries[0] ?? {};
        const body = typeof first.body === "string" ? first.body : "";
        const openclawMeta =
          (first.openclaw as Record<string, unknown> | undefined) ?? {};
        const events = group.map((g) => g.event);
        const data: Record<string, unknown> = {
          name,
          description: typeof first.description === "string" ? first.description : `Hook: ${name}`,
          metadata: { openclaw: { ...openclawMeta, events } },
        };
        // The HOOK.md file's body (Markdown after the closing `---`)
        // MUST be preserved verbatim on round-trip. Normalize trailing
        // whitespace (strip a single trailing newline if present, since
        // the renderFrontmatter output already ends with one) so the
        // round-trip is idempotent — reading back produces the same
        // body the writer started with, not "one extra newline".
        const normalizedBody = body.replace(/\r?\n$/, "");
        const mdRaw = normalizedBody
          ? `${renderFrontmatter(data)}${normalizedBody}\n`
          : renderFrontmatter(data);
        const mdPath = path.join(hookDir, "HOOK.md");
        const handlerPath = path.join(hookDir, "handler.js");
        const firstScript = typeof first.script === "string" ? first.script : "";
        const handlerRaw =
          firstEntries.length === 1 && isRawJsHandlerEntry(first, firstScript)
            ? firstScript
            : renderShellHookHandler(
                firstEntries.length > 0
                  ? firstEntries.map(toShellCommandSpec)
                  : [{ command: "" }],
              );

        // Emit HOOK.md change.
        const mdExisting = fs.existsSync(mdPath) ? fs.readFileSync(mdPath, "utf8") : undefined;
        if (mdExisting !== mdRaw) {
          changes.push({
            target,
            kind: mdExisting === undefined ? "create" : "update",
            ownership: "full",
            scope: "project",
            path: path.relative(root, mdPath).split(path.sep).join("/"),
            beforeHash: mdExisting === undefined ? null : sha256(mdExisting),
            afterHash: sha256(mdRaw),
            content: mdRaw,
            risk: "low",
            requiresApproval: false,
            atomicState: "planned",
          });
        }
        // Emit handler.js change.
        const handlerExisting = fs.existsSync(handlerPath)
          ? fs.readFileSync(handlerPath, "utf8")
          : undefined;
        if (handlerExisting !== handlerRaw) {
          changes.push({
            target,
            kind: handlerExisting === undefined ? "create" : "update",
            ownership: "full",
            scope: "project",
            path: path.relative(root, handlerPath).split(path.sep).join("/"),
            beforeHash: handlerExisting === undefined ? null : sha256(handlerExisting),
            afterHash: sha256(handlerRaw),
            content: handlerRaw,
            risk: "low",
            requiresApproval: false,
            atomicState: "planned",
          });
        }
      }
      return changes;
    },
  };
}
