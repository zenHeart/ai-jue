import { z } from 'zod';
import { assertNoLiteralCredentials } from './security';
import type { CapabilityRegistry } from './capability-registry';
import {
  CANONICAL_DOCUMENT_KEYS,
  type CanonicalDocumentKey,
} from './capability-types';

const StringListSchema = z.array(z.string());

const McpServerSchema = z.looseObject({
  command: z.string().optional(),
  url: z.string().optional(),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  disabled: z.boolean().optional(),
  autoApprove: StringListSchema.optional(),
  scope: z.enum(['local', 'project', 'user']).optional(),
}).superRefine((server, ctx) => {
  if (server.command === undefined && server.url === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['command'],
      message: 'MCP server must define a command or url.',
    });
  }
});

const SupportFileSchema = z.union([
  z.string(),
  z.strictObject({
    content: z.string(),
    encoding: z.enum(['utf8', 'base64']),
  }),
]);

const AssetBundleSchema = z.looseObject({
  references: z.record(z.string(), SupportFileSchema).optional(),
  scripts: z.record(z.string(), SupportFileSchema).optional(),
  assets: z.record(z.string(), SupportFileSchema).optional(),
  files: z.record(z.string(), SupportFileSchema).optional(),
});

const PromptLikeAssetSchema = z.looseObject({
  content: z.string().optional(),
  prompt: z.string().optional(),
  description: z.string().optional(),
});

function requireCapabilityBody(
  value: { content?: string; prompt?: string },
  ctx: z.RefinementCtx,
): void {
  const body = value.prompt ?? value.content;
  if (typeof body !== 'string' || body.trim().length === 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['prompt'],
      message: 'Capability must define a non-empty prompt or content body.',
    });
  }
}

const RuleSchema = PromptLikeAssetSchema.extend({
  globs: z.union([z.string(), StringListSchema]).optional(),
  alwaysApply: z.boolean().optional(),
}).superRefine(requireCapabilityBody);

const SkillSchema = PromptLikeAssetSchema.extend({
  name: z.string().optional(),
  description: z.string().optional(),
  "allowed-tools": StringListSchema.optional(),
  allowedTools: StringListSchema.optional(),
  disableModelInvocation: z.boolean().optional(),
  userInvocable: z.boolean().optional(),
}).extend(AssetBundleSchema.shape).superRefine(requireCapabilityBody);

const CommandSchema = PromptLikeAssetSchema.extend({
  triggers: z.array(z.string()).optional(),
  disableModelInvocation: z.boolean().optional(),
  userInvocable: z.boolean().optional(),
}).superRefine(requireCapabilityBody);

const HookObjectSchema = z.looseObject({
  script: z.string(),
  commandWindows: z.string().optional(),
  // Compatibility input only. Canonical parsing removes this alias below.
  scriptWindows: z.string().optional(),
  matcher: z.string().optional(),
  tools: StringListSchema.optional(),
  type: z.string().optional(),
  async: z.boolean().optional(),
  timeout: z.number().int().positive().optional(),
});

const NormalizedHookObjectSchema = HookObjectSchema.transform(({ scriptWindows, ...hook }, ctx) => {
  if (scriptWindows === undefined) return hook;
  if (hook.commandWindows !== undefined && hook.commandWindows !== scriptWindows) {
    ctx.addIssue({
      code: 'custom',
      path: ['commandWindows'],
      message: 'commandWindows and scriptWindows must match when both are provided',
    });
    return z.NEVER;
  }
  return { ...hook, commandWindows: scriptWindows };
});

export type HookObject = z.infer<typeof NormalizedHookObjectSchema>;

const HookSchema = z.union([
  z.string(),
  NormalizedHookObjectSchema,
  z.array(NormalizedHookObjectSchema).min(1),
]);

const AgentSchema = PromptLikeAssetSchema.extend({
  name: z.string().optional(),
  description: z.string().optional(),
  skills: StringListSchema.optional(),
}).superRefine(requireCapabilityBody);

const ContextSchema = z.looseObject({
  global: z.string().optional(),
});

/**
 * `CanonicalDocument` is the six atomic Capabilities plus global context —
 * nothing else. It is the only shape Adapters may consume; ProjectConfig-only
 * fields (`presets`, `capabilities` refs, `extends`, `tools`, `language`, the
 * legacy `prompts` bag) never appear on it. It lives in `ai-jue-core` (not
 * the CLI package) because Adapters depend only on `ai-jue-core`.
 */
const canonicalDocumentShape = {
  context: ContextSchema.optional(),
  rules: z.record(z.string(), RuleSchema).optional(),
  commands: z.record(z.string(), CommandSchema).optional(),
  skills: z.record(z.string(), SkillSchema).optional(),
  agents: z.record(z.string(), AgentSchema).optional(),
  hooks: z.record(z.string(), HookSchema).optional(),
  mcp: z.object({ servers: z.record(z.string(), McpServerSchema).optional() }).optional(),
  // Extension-owned values are validated by the immutable registry at runtime.
  extensions: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
} satisfies Record<CanonicalDocumentKey, z.ZodType>;

const CanonicalDocumentSchema = z.strictObject(canonicalDocumentShape);

export type CanonicalDocument = z.infer<typeof CanonicalDocumentSchema>;

/**
 * Projects a resolved config bag down to `CanonicalDocument`. This is the
 * single place that enforces "target-private configuration does not enter
 * Canonical": any field not in `CANONICAL_DOCUMENT_KEYS` is dropped, not merely
 * ignored by convention. Accepts any keyed record (not just `ProjectConfig`'s
 * `MergedConfig`, which is CLI-package-owned) since only Canonical document
 * keys are ever read from it.
 */
export function toCanonicalDocument(
  config: Record<string, unknown>,
  extensionValues?: Record<string, Record<string, unknown>>,
  registry?: CapabilityRegistry,
): CanonicalDocument {
  const picked: Record<string, unknown> = {};
  for (const key of CANONICAL_DOCUMENT_KEYS) {
    // `ProjectConfig.extensions` is the trusted package allowlist. Only the
    // resolved registry values may cross into Canonical as a record.
    if (key === 'extensions' && Array.isArray(config[key])) continue;
    if (config[key] !== undefined) {
      picked[key] = config[key];
    }
  }
  if (extensionValues !== undefined) picked.extensions = extensionValues;
  if (extensionValues !== undefined && !registry) {
    throw new Error('Canonical Extension Capability values require a frozen registry');
  }
  const document = CanonicalDocumentSchema.parse(picked);
  // Fill gaps after composition so generated metadata never overrides a preset
  // or exposes a skill body in the Agent's discovery catalog.
  for (const [id, skill] of Object.entries(document.skills ?? {})) {
    if (!skill.name?.trim()) skill.name = id;
    if (!skill.description?.trim()) skill.description = `Run the ${id} skill.`;
  }
  // Central defense-in-depth boundary: reject literal credentials before a
  // Canonical document reaches any Adapter's write() or leaves read().
  assertNoLiteralCredentials(document, 'Canonical document');
  return registry ? registry.validateDocument(document) : document;
}

export {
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
};
