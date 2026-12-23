import { readdir } from 'node:fs/promises';
import { cosmiconfig } from 'cosmiconfig';
import { z } from 'zod';
import { CONFIG_FILE } from './paths';
import { t } from './i18n';

import {
  AgentSchema,
  CanonicalDocumentSchema,
  CommandSchema,
  ContextSchema,
  HookObjectSchema,
  HookSchema,
  McpServerSchema,
  RuleSchema,
  SkillSchema,
  SupportFileSchema,
  toCanonicalDocument,
  isExtensionCapabilityType,
  isBuiltinCapabilityType,
  CANONICAL_DOCUMENT_KEYS,
} from 'ai-jue-core';
import type { CanonicalDocument } from 'ai-jue-core';

const CapabilityRefSchema = z.object({
  source: z.string().regex(/^(file|npm|github):.+/),
  type: z.string().refine(
    (value) =>
      isBuiltinCapabilityType(value) ||
      isExtensionCapabilityType(value),
    { message: 'Capability type must be a built-in type or a namespaced Extension type' },
  ),
  ref: z.string().optional(),
  path: z.string().optional(),
  config: z.record(z.string(), z.unknown()).optional(),
  integrity: z.string().optional(),
  status: z.never().optional(),
}).strict();

const PresetNamesSchema = z.array(z.string().trim().min(1));

// A leaf package can declare an empty dependency list. Project selections must be nonempty.
export const PresetMetadataSchema = z.object({
  presets: PresetNamesSchema.optional(),
  capabilities: z.unknown().optional(),
}).optional();

// Reject misplaced server maps before merging. Preset layers may supply partial
// entries, so Core validates the individual servers after composition.
export const McpSourceSchema = z.strictObject({
  servers: z.record(z.string(), z.unknown()).optional(),
}, { error: () => t('common.invalid_mcp') || 'Use a servers map for MCP connections.' });

const ConfigSchema = z
  .looseObject({
    presets: PresetNamesSchema.min(1).optional(),
    runtimeDir: z.string().trim().min(1).optional(),
    extensions: z.array(z.string()).optional(),
    language: z.string().optional(),
    mcp: McpSourceSchema.pipe(CanonicalDocumentSchema.shape.mcp.unwrap()).optional(),
    context: ContextSchema.optional(),
    commands: z.record(z.string(), CommandSchema).optional(),
    rules: z.record(z.string(), RuleSchema).optional(),
    skills: z.record(z.string(), SkillSchema).optional(),
    hooks: z.record(z.string(), HookSchema).optional(),
    agents: z.record(z.string(), AgentSchema).optional(),
    tools: z.record(z.string(), z.any()).optional(),
    capabilities: z.record(z.string(), CapabilityRefSchema).optional(),
    /** Per-adapter Artifact selection (RFC-0002). */
    targets: z
      .record(
        z.string(),
        z.strictObject({
          enabled: z.boolean().optional(),
          artifact: z.string().optional(),
          scope: z.enum(['project', 'user']).optional(),
          onUnsupported: z.enum(['error', 'skip']).optional(),
        }),
      )
      .optional(),
  })
  .superRefine((config, ctx) => {
    const projectConfigKeys = [
      'runtimeDir',
      'presets',
      'language',
      'tools',
      'capabilities',
      'targets',
    ] as const;
    const allowedTopLevelKeys = new Set<string>([
      ...projectConfigKeys,
      ...CANONICAL_DOCUMENT_KEYS,
    ]);

    for (const key of Object.keys(config)) {
      if (!allowedTopLevelKeys.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: `Unknown top-level capability field "${key}". Move tool-specific config under tools.<tool> or a canonical capability field.`,
        });
      }
    }

  });

export type MergedConfig = z.infer<typeof ConfigSchema> & { [key: string]: any };

export type { CanonicalDocument };
export {
  AgentSchema,
  CanonicalDocumentSchema,
  CapabilityRefSchema,
  CommandSchema,
  ConfigSchema,
  ContextSchema,
  HookObjectSchema,
  HookSchema,
  McpServerSchema,
  RuleSchema,
  SkillSchema,
  SupportFileSchema,
  toCanonicalDocument,
};

const explorer = cosmiconfig('jue', {
  searchPlaces: [CONFIG_FILE],
  searchStrategy: 'none',
  cache: false,
});

export class ConfigError extends Error {
  readonly exitCode = 1;

  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'ConfigError';
  }
}

function describeErrorSafely(error: unknown): string {
  if (!(error instanceof Error)) return 'Unknown error';
  const name = error instanceof SyntaxError
    ? 'SyntaxError'
    : error instanceof TypeError
      ? 'TypeError'
      : error instanceof RangeError
        ? 'RangeError'
        : 'Error';
  const position = /position\s+(\d+)/i.exec(error.message)?.[1];
  const lineColumn = /line\s+(\d+)\s+column\s+(\d+)/i.exec(error.message);
  const location = lineColumn
    ? ` line=${lineColumn[1]} column=${lineColumn[2]}`
    : position
      ? ` position=${position}`
      : '';
  return `${name}${location}`;
}

function describeValidationError(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.map(String).join('.') : 'root';
      return `${path}: ${issue.message}`;
    })
    .join('; ');
}

export async function loadConfig(configPath?: string): Promise<MergedConfig> {
  let result: Awaited<ReturnType<typeof explorer.search>>;
  const root = configPath ?? process.cwd();
  let files: string[] = [];
  try {
    result = await explorer.search(root);
    if (!result || result.config === undefined) files = await readdir(root);
  } catch (error) {
    throw new ConfigError(`Unable to load configuration: ${describeErrorSafely(error)}`, error);
  }

  if (!result || result.config === undefined) {
    // Never load alternative files or echo arbitrary names in diagnostics.
    if (files.some(name => /^jue\.config\./i.test(name))) {
      const file = files.includes('jue.config.json') ? 'jue.config.json' : 'jue.config.*';
      throw new ConfigError(t('common.invalid_config_file', { file }));
    }
    return {};
  }

  let config: unknown = result.config;
  try {
    if (typeof config === 'function') {
      config = config();
      if (config instanceof Promise) {
        config = await config;
      }
    }
  } catch (error) {
    throw new ConfigError(
      `Unable to evaluate configuration${result.filepath ? ` (${result.filepath})` : ''}: ${describeErrorSafely(error)}`,
      error,
    );
  }

  try {
    return ConfigSchema.parse(config);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ConfigError(
        `Configuration validation failed${result.filepath ? ` (${result.filepath})` : ''}: ${describeValidationError(error)}`,
        error,
      );
    }
    throw new ConfigError(`Unable to parse configuration: ${describeErrorSafely(error)}`, error);
  }
}
