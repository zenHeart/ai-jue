import { isDeepStrictEqual } from 'node:util';
import * as yaml from 'js-yaml';

export interface SplitFrontmatter {
  /** Raw YAML text between the `---` fences, or `null` if there is none. */
  frontmatterText: string | null;
  body: string;
}

/**
 * Splits `---\n<yaml>\n---\n<body>` markdown into its YAML text and body,
 * without parsing the YAML itself — callers bring their own YAML parser so
 * this stays a plain string utility reusable by every Adapter's Read
 * direction without adding a YAML dependency to `ai-jue-core`.
 */
export function splitFrontmatter(raw: string): SplitFrontmatter {
  if (!raw.startsWith('---\n')) {
    return { frontmatterText: null, body: raw };
  }
  const closing = /\n---(?:\n|$)/.exec(raw.slice(3));
  if (!closing) {
    return { frontmatterText: null, body: raw };
  }
  const closingIndex = 3 + closing.index;
  return {
    frontmatterText: raw.slice(4, closingIndex),
    body: raw.slice(closingIndex + closing[0].length),
  };
}

export interface ParsedFrontmatter extends SplitFrontmatter {
  attributes: Record<string, unknown>;
}

/**
 * Canonical Markdown frontmatter parser shared by Preset loading and Adapter
 * mappings. Normalizes BOM/CRLF, preserves body whitespace, and fails closed on
 * invalid or non-mapping YAML.
 */
export function parseFrontmatter(raw: string): ParsedFrontmatter {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const { frontmatterText, body } = splitFrontmatter(normalized);
  if (frontmatterText === null) {
    return { frontmatterText, body, attributes: {} };
  }
  let parsed: unknown;
  try {
    parsed = yaml.load(frontmatterText, { schema: yaml.JSON_SCHEMA });
  } catch (error) {
    const mark = (error as { mark?: { line?: number; column?: number } }).mark;
    const location = mark?.line !== undefined && mark.column !== undefined
      ? ` at line ${mark.line + 1}, column ${mark.column + 1}`
      : '';
    throw new Error(`Invalid YAML frontmatter${location}`);
  }
  if (parsed === undefined) {
    return { frontmatterText, body, attributes: {} };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('YAML frontmatter must be a mapping');
  }
  return {
    frontmatterText,
    body,
    attributes: parsed as Record<string, unknown>,
  };
}

/** Compare parsed metadata and the body as read by the skill mapping. Attachments stay byte-exact. */
export function equivalentMarkdown(left: string, right: string): boolean {
  const a = parseFrontmatter(left);
  const b = parseFrontmatter(right);
  return a.body.trim() === b.body.trim() && isDeepStrictEqual(a.attributes, b.attributes);
}
