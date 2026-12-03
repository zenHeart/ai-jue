import { cosmiconfig } from 'cosmiconfig';
import { z } from 'zod';
import fs from 'fs';
import path from 'path';
import {
  AgentSchema,
  CanonicalDocumentSchema,
  CommandSchema,
  ContextSchema,
  HookObjectSchema,
  HookSchema,
  McpServerSchema,
  PromptLikeAssetSchema,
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

const ConfigSchema = z
  .looseObject({
    preset: z.string().optional(),
    presets: z.array(z.string()).optional(),
    extends: z
      .record(z.string(), z.union([z.string(), z.array(z.string())]))
      .optional(),
    extensions: z.array(z.string()).optional(),
    language: z.string().optional(),
    mcp: z
      .object({
        servers: z.record(z.string(), McpServerSchema).optional(),
      })
      .optional(),
    context: ContextSchema.optional(),
    commands: z.record(z.string(), CommandSchema).optional(),
    prompts: z.record(z.string(), PromptLikeAssetSchema).optional(),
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
    // Allow other properties for flexibility, but validate core ones
  })
  .superRefine((config, ctx) => {
    const projectConfigKeys = [
      'preset',
      'presets',
      'extends',
      'language',
      'prompts',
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

    if (config.preset && Array.isArray(config.presets) && config.presets.length > 0) {
      ctx.addIssue({
        code: 'custom',
        path: ["preset"],
        message: "Invalid combination: use either 'preset' or 'presets', not both.",
      });
    }

    if (Array.isArray(config.presets) && config.presets.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ["presets"],
        message: "Invalid combination: 'presets' must not be an empty array.",
      });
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
  PromptLikeAssetSchema,
  RuleSchema,
  SkillSchema,
  SupportFileSchema,
  toCanonicalDocument,
};

const explorer = cosmiconfig('ai', {
  searchPlaces: [
    'ai.config.js',
    'ai.config.cjs',
    'ai.config.json',
    '.airc.js',
    '.airc.cjs',
    '.airc.json',
    'jue.config.js',
    'jue.config.cjs',
    'jue.config.json',
    '.juerc.js',
    '.juerc.cjs',
    '.juerc.json',
    'package.json'
  ],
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
  try {
    if (configPath) {
      const resolved = path.resolve(configPath);
      result = fs.statSync(resolved).isDirectory()
        ? await explorer.search(resolved)
        : await explorer.load(resolved);
    } else {
      result = await explorer.search();
    }
  } catch (error) {
    throw new ConfigError(`Unable to load configuration: ${describeErrorSafely(error)}`, error);
  }

  if (!result || result.config === undefined) {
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
