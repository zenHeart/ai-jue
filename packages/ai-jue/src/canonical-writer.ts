import fs from "fs";
import path from "path";
import { ASSET_DIR, EXTENSION_ASSET_FILE } from "./paths";
import { isDeepStrictEqual } from "node:util";
import * as yaml from "js-yaml";
import {
  assertNoLiteralCredentials,
  CanonicalDocumentSchema,
  getAssetText,
  equivalentMarkdown,
  resolvePathWithinRoot,
  type CanonicalDocument,
  type CapabilityRegistry,
  type SupportFile,
} from "ai-jue-core";

export interface CanonicalWriteFile {
  path: string;
  content: Buffer;
}

export interface CanonicalWriteOptions {
  dryRun?: boolean;
  readsProjectInstructions?: boolean;
  registry?: CapabilityRegistry;
}

export interface CanonicalWriteResult {
  dryRun: boolean;
  files: CanonicalWriteFile[];
  written: string[];
  unchanged: string[];
  conflicts: string[];
}

export class CanonicalWriteConflictError extends Error {
  readonly exitCode = 1;

  constructor(readonly conflicts: string[]) {
    super(
      `Canonical write skipped because existing files differ: ${conflicts.join(", ")}. ` +
        "Move or reconcile them before retrying; canonical writes never overwrite user files.",
    );
    this.name = "CanonicalWriteConflictError";
  }
}

const MARKDOWN_BODY_KEYS = new Set(["content", "prompt"]);
const SKILL_BUNDLE_KEYS = ["references", "scripts", "assets", "files"] as const;

function assertSafeText(content: string, location: string): void {
  try {
    assertNoLiteralCredentials(content, location);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${message}; replace literal secrets with runtime placeholders such as \${ENV_VAR}`,
    );
  }
}

function supportFileBuffer(file: SupportFile, location: string): Buffer {
  if (typeof file === "string") {
    assertSafeText(file, location);
    return Buffer.from(file, "utf8");
  }
  if (!file || (file.encoding !== "utf8" && file.encoding !== "base64")) {
    throw new Error(`Unsupported support file encoding: ${location}`);
  }
  if (file.encoding === "utf8") {
    assertSafeText(file.content, location);
    return Buffer.from(file.content, "utf8");
  }

  const decoded = Buffer.from(file.content, "base64");
  const asText = decoded.toString("utf8");
  if (Buffer.from(asText, "utf8").equals(decoded)) {
    assertSafeText(asText, location);
  }
  return decoded;
}

/** Only Skill attachments move out of the frontmatter into separate files. */
function renderMarkdownAsset(
  asset: Record<string, unknown>,
  location: string,
  attachmentKeys: readonly string[] = [],
): string {
  const body = getAssetText(asset);
  assertSafeText(body, location);
  const attributes = Object.fromEntries(
    Object.entries(asset).filter(([key]) =>
      !MARKDOWN_BODY_KEYS.has(key) && !attachmentKeys.includes(key),
    ),
  );
  if (Object.keys(attributes).length === 0) return body;
  const frontmatter = yaml.dump(attributes, { lineWidth: -1, noRefs: true }).trim();
  assertSafeText(frontmatter, `${location} frontmatter`);
  return `---\n${frontmatter}\n---\n${body}`;
}

function jsonFile(value: unknown, location: string): Buffer {
  const content = `${JSON.stringify(value, null, 2)}\n`;
  assertSafeText(content, location);
  return Buffer.from(content, "utf8");
}

/**
 * Serializes a Canonical document into the portable `.agents/` asset layout.
 * Existing different files are conflicts; identical files are left untouched.
 * Dry-run performs the same validation and conflict preflight without writing.
 */
export function writeCanonicalDocument(
  document: CanonicalDocument,
  root: string,
  options: CanonicalWriteOptions = {},
): CanonicalWriteResult {
  const validated = CanonicalDocumentSchema.parse(document);
  try {
    assertNoLiteralCredentials(validated, "Canonical document");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      `${message}; replace literal secrets with runtime placeholders such as \${ENV_VAR}`,
    );
  }
  let extensionContent: Buffer | undefined;
  if (validated.extensions && Object.keys(validated.extensions).length > 0) {
    if (!options.registry) throw new Error("Canonical Extension values require a trusted registry");
    const normalized = options.registry.validateDocument(validated).extensions;
    assertNoLiteralCredentials(normalized, "Canonical Extension values");
    extensionContent = jsonFile(normalized, "Canonical Extension values");
    // Refuse JSON serialization that silently drops or changes Schema-approved data.
    if (!isDeepStrictEqual(JSON.parse(extensionContent.toString("utf8")), normalized)) {
      throw new Error("Canonical Extension values must be losslessly JSON-serializable");
    }
  }

  const files = new Map<string, Buffer>();
  // Only rendered asset entries have parsed Markdown semantics. An attachment
  // named SKILL.md still needs a byte-for-byte comparison.
  const markdown = new Set<string>();
  const addFile = (relativePath: string, content: Buffer, renderedMarkdown = false): void => {
    if (relativePath !== "AGENTS.md") relativePath = ASSET_DIR + "/" + relativePath;
    resolvePathWithinRoot(root, relativePath, { rejectSymlinks: true });
    const portablePath = relativePath.split(path.sep).join("/");
    const existing = files.get(portablePath);
    if (existing && !existing.equals(content)) {
      throw new Error(`Canonical write contains conflicting outputs for ${portablePath}`);
    }
    files.set(portablePath, content);
    if (renderedMarkdown) markdown.add(portablePath);
  };

  if (extensionContent) addFile(EXTENSION_ASSET_FILE, extensionContent);

  if (validated.context?.global !== undefined) {
    assertSafeText(validated.context.global, "Canonical context.global");
    addFile("AGENTS.md", Buffer.from(validated.context.global, "utf8"));
  }

  for (const section of ["rules", "commands", "agents"] as const) {
    for (const [id, asset] of Object.entries(validated[section] ?? {})) {
      addFile(
        `${section}/${id}.md`,
        Buffer.from(renderMarkdownAsset(asset, `Canonical ${section}.${id}`), "utf8"),
        true,
      );
    }
  }

  for (const [id, skill] of Object.entries(validated.skills ?? {})) {
    const skillRoot = `skills/${id}`;
    addFile(
      `${skillRoot}/SKILL.md`,
      Buffer.from(renderMarkdownAsset(skill, `Canonical skills.${id}`, SKILL_BUNDLE_KEYS), "utf8"),
      true,
    );
    for (const bundleKey of SKILL_BUNDLE_KEYS) {
      const bundle = skill[bundleKey];
      for (const [relativePath, file] of Object.entries(bundle ?? {})) {
        const prefix = bundleKey === "files" ? skillRoot : `${skillRoot}/${bundleKey}`;
        addFile(
          `${prefix}/${relativePath}`,
          supportFileBuffer(file, `Canonical skills.${id}.${bundleKey}.${relativePath}`),
        );
      }
    }
  }

  for (const [id, hook] of Object.entries(validated.hooks ?? {})) {
    addFile(`hooks/${id}/index.json`, jsonFile(hook, `Canonical hooks.${id}`));
  }

  if (validated.mcp !== undefined) {
    addFile("mcp.json", jsonFile(validated.mcp, "Canonical mcp"));
  }

  const plannedFiles = [...files.entries()]
    .map(([filePath, content]) => ({ path: filePath, content }))
    .sort((left, right) => left.path.localeCompare(right.path));
  const conflicts: string[] = [];
  const unchanged = new Set<string>();
  for (const file of plannedFiles) {
    const absolutePath = resolvePathWithinRoot(root, file.path, { rejectSymlinks: true });
    if (!fs.existsSync(absolutePath)) continue;
    const stat = fs.lstatSync(absolutePath);
    const existing = stat.isFile() ? fs.readFileSync(absolutePath) : undefined;
    const same = existing && (existing.equals(file.content) ||
      // Native readers trim the shared file. Compare its full text, including
      // any managed markers, and leave the original bytes in place.
      (options.readsProjectInstructions && file.path === "AGENTS.md" &&
        Buffer.from(existing.toString("utf8").trim()).equals(file.content)) ||
      (markdown.has(file.path) && equivalentMarkdown(existing.toString("utf8"), file.content.toString("utf8"))));
    if (!same) {
      conflicts.push(file.path);
    } else {
      unchanged.add(file.path);
    }
  }

  const dryRun = Boolean(options.dryRun);
  if (conflicts.length > 0 && !dryRun) {
    throw new CanonicalWriteConflictError(conflicts);
  }

  const written: string[] = [];
  if (!dryRun) {
    try {
      for (const file of plannedFiles) {
        if (unchanged.has(file.path)) continue;
        const absolutePath = resolvePathWithinRoot(root, file.path, { rejectSymlinks: true });
        fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
        fs.writeFileSync(absolutePath, file.content, { flag: "wx" });
        written.push(file.path);
      }
    } catch (error) {
      for (const relativePath of written.reverse()) {
        const absolutePath = resolvePathWithinRoot(root, relativePath, { rejectSymlinks: true });
        fs.rmSync(absolutePath, { force: true });
      }
      throw error;
    }
  }

  return { dryRun, files: plannedFiles, written, unchanged: [...unchanged], conflicts };
}
