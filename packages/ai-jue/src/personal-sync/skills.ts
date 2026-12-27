import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {
  applyExecution,
  equivalentMarkdown,
  hashArtifactContent,
  resolvePathWithinRoot,
  type ApplyScope,
  type ArtifactChange,
} from "ai-jue-core";
import { loadAdapterSelection } from "../extension-loader";
import { resolveAdapterAlias } from "../adapter-discovery";
import type { BuiltinAdapterBootstrap } from "../builtin-adapter-bootstrap";
import {
  CanonicalWriteConflictError,
  writeCanonicalDocument,
} from "../canonical-writer";

export type Target = "claude" | "codex";

/** Resolve the same declared layout used by inventory, without probing a dummy skill. */
export function skillDirectory(
  target: Target, baseDir: string, scope: ApplyScope = "user",
  composition?: readonly BuiltinAdapterBootstrap[],
): string {
  const adapter = loadAdapterSelection(resolveAdapterAlias(target, baseDir, composition), baseDir);
  const layout = adapter.metadata?.skillRoots;
  const dir = layout?.[scope];
  if (!dir || layout.categorized) throw new Error("Expected a flat skill directory for " + target);
  return dir;
}

export type Files = Map<string, Buffer>;
export type Fingerprints = Record<string, string>;

export function targetName(value: string): Target {
  // One physical .agents skill must have a single transaction and conflict key.
  if (value === "grok") return "codex";
  if (value === "claude" || value === "codex") return value;
  throw new Error("Personal skill sync supports claude, codex and grok.");
}
export function isSkillName(value: string): boolean {
  return /^[a-z0-9][a-z0-9_.-]*$/i.test(value) && !["constructor", "prototype"].includes(value);
}
export function skillName(value: string): string {
  if (!isSkillName(value)) throw new Error("Invalid skill name.");
  return value;
}
export function safe(root: string, relative: string): string {
  return resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
}
export function skillNames(home: string, relative: string): string[] {
  const root = safe(home, relative);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isDirectory() &&
        fs.existsSync(path.join(root, entry.name, "SKILL.md")),
    )
    .map((entry) => entry.name)
    .sort();
}
export function filesAt(root: string, relative: string): Files {
  const files: Files = new Map();
  const dir = safe(root, relative);
  if (!fs.existsSync(dir)) return files;
  function visit(prefix: string): void {
    for (const entry of fs.readdirSync(path.join(dir, prefix), {
      withFileTypes: true,
    })) {
      const name = prefix ? prefix + "/" + entry.name : entry.name;
      const file = safe(root, relative + "/" + name);
      if (entry.isDirectory()) visit(name);
      else if (entry.isFile()) files.set(name, fs.readFileSync(file));
      else throw new Error("Unsupported file in skill: " + name);
    }
  }
  visit("");
  return files;
}
/** Preserve local formatting when the declared metadata, body and attachment bytes match. */
export function equivalentSkills(left: Files, right: Files): boolean {
  if (left.size !== right.size) return false;
  for (const [name, bytes] of left) {
    const other = right.get(name);
    if (!other) return false;
    if (!bytes.equals(other) && (name !== "SKILL.md" || !equivalentMarkdown(bytes.toString(), other.toString())))
      return false;
  }
  return true;
}
export function hashes(files: Files): Fingerprints {
  return Object.fromEntries(
    [...files]
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([name, bytes]) => [name, hashArtifactContent(bytes)]),
  );
}
export function equal(a: Fingerprints, b: Fingerprints): boolean {
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => a[key] === b[key])
  );
}
export function planFiles(
  relative: string,
  local: Files,
  desired: Files,
): ArtifactChange[] {
  const changes: ArtifactChange[] = [];
  for (const file of new Set([...local.keys(), ...desired.keys()])) {
    const before = local.get(file),
      after = desired.get(file);
    if (before && after && before.equals(after)) continue;
    changes.push({
      path: relative + "/" + file,
      target: "personal-skills",
      scope: "user",
      kind: after ? (before ? "update" : "create") : "delete",
      ownership: "full",
      content: after && {
        content: after.toString("base64"),
        encoding: "base64",
      },
      beforeHash: before ? hashArtifactContent(before) : null,
      afterHash: after ? hashArtifactContent(after) : null,
      risk: "low",
      requiresApproval: false,
      atomicState: "planned",
    });
  }
  return changes;
}
export function installFiles(home: string, changes: ArtifactChange[]): void {
  const result = applyExecution(home, changes, { expectedScope: "user" });
  if (!["applied", "no-change"].includes(result.status))
    throw new Error(
      "Skill transaction: " + result.status + " " + (result.error ?? ""),
    );
}

/** Read only explicitly selected skills. Other user files, including MCP credentials, stay outside Adapter discovery. */
export async function capture(
  home: string,
  target: Target,
  names: string[],
  cwd: string,
  dryRun: boolean,
  adapterRoot = cwd,
  scope: ApplyScope = "user",
  composition?: readonly BuiltinAdapterBootstrap[],
) {
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), "jue-capture-"));
  try {
    const relative = skillDirectory(target, adapterRoot, scope, composition);
    for (const raw of names) {
      const dir = relative + "/" + skillName(raw);
      const files = filesAt(home, dir);
      if (!files.has("SKILL.md")) throw new Error("Missing skill: " + raw);
      for (const [name, data] of files) {
        if (
          /(?:^|\/)(?:\.env(?:\..*)?|node_modules|\.git|id_rsa|id_ed25519)(?:\/|$)/i.test(
            name,
          )
        )
          throw new Error(
            "Excluded machine-local file in selected skill: " + name,
          );
        if (
          /(?:\/(?:Users|home)\/[^/\s]+\/|[a-z]:[\\/]Users[\\/][^\\/\s]+[\\/])/i.test(
            data.toString("utf8"),
          )
        )
          throw new Error(
            "Replace the machine-specific home path in " +
              name +
              " before publishing.",
          );
        const file = safe(stage, dir + "/" + name);
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, data);
      }
    }
    const adapter = loadAdapterSelection(
      resolveAdapterAlias(target, adapterRoot, composition),
      adapterRoot,
    );
    const doc = await adapter.read({
      artifactRoot: stage,
      scope,
      artifactKind: "project",
    });
    if (
      names.some(
        (name) => !Object.prototype.hasOwnProperty.call(doc.skills ?? {}, name),
      )
    )
      throw new Error("Incomplete Adapter read.");
    const canonical = { skills: doc.skills };
    const preview = writeCanonicalDocument(canonical, cwd, {
      dryRun: true,
    });
    for (const name of names) {
      const existing = filesAt(cwd, ".agents/skills/" + name);
      if (!existing.size) continue;
      const prefix = ".agents/skills/" + name + "/";
      const desired = new Set(
        preview.files
          .filter((file) => file.path.startsWith(prefix))
          .map((file) => file.path.slice(prefix.length)),
      );
      for (const file of new Set([...existing.keys(), ...desired])) {
        if (existing.has(file) !== desired.has(file))
          preview.conflicts.push(prefix + file);
      }
    }
    if (dryRun) return preview;
    if (preview.conflicts.length)
      throw new CanonicalWriteConflictError(preview.conflicts);
    return writeCanonicalDocument(canonical, cwd);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
}
