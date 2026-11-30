import { z } from 'zod';
<<<<<<< HEAD
import { assertNoLiteralCredentials } from './security';

const StringListSchema = z.array(z.string());

const McpServerSchema = z.looseObject({
  command: z.string(),
=======
import type { CapabilityRegistry } from './capability-registry';

const StringListSchema = z.array(z.string());

const McpServerSchema = z.object({
  command: z.string().min(1).optional(),
  // Keep URL-like values opaque so environment references and target-specific
  // endpoint forms remain portable through the Canonical DSL.
  url: z.string().min(1).optional(),
  type: z.string().optional(),
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  headers: z.record(z.string(), z.string()).optional(),
  disabled: z.boolean().optional(),
  autoApprove: StringListSchema.optional(),
  scope: z.enum(['local', 'project', 'user']).optional(),
<<<<<<< HEAD
=======
}).passthrough().superRefine((server, ctx) => {
  if (server.command === undefined && server.url === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['command'],
      message: 'MCP server must define a command or url.',
    });
  }
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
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

<<<<<<< HEAD
const HookObjectSchema = z.looseObject({
  script: z.string(),
  commandWindows: z.string().optional(),
=======
const HookObjectSchema = z.object({
  script: z.string().optional(),
  scriptWindows: z.string().optional(),
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  matcher: z.string().optional(),
  tools: StringListSchema.optional(),
  type: z.string().optional(),
  async: z.boolean().optional(),
  timeout: z.number().int().positive().optional(),
<<<<<<< HEAD
});

export type HookObject = z.infer<typeof HookObjectSchema>;
=======
}).passthrough().superRefine((hook, ctx) => {
  if (hook.script === undefined && hook.scriptWindows === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['script'],
      message: 'Hook must define a script or scriptWindows command.',
    });
  }
});
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

const HookSchema = z.union([
  z.string(),
  HookObjectSchema,
  z.array(HookObjectSchema).min(1),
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
const CanonicalDocumentSchema = z.strictObject({
  context: ContextSchema.optional(),
  rules: z.record(z.string(), RuleSchema).optional(),
  commands: z.record(z.string(), CommandSchema).optional(),
  skills: z.record(z.string(), SkillSchema).optional(),
  agents: z.record(z.string(), AgentSchema).optional(),
  hooks: z.record(z.string(), HookSchema).optional(),
  mcp: z.object({ servers: z.record(z.string(), McpServerSchema).optional() }).optional(),
<<<<<<< HEAD
});
=======
  // Values are validated by the immutable Extension registry after bootstrap.
  extensions: z.record(z.string(), z.record(z.string(), z.unknown())).optional(),
}).strict();
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)

export type CanonicalDocument = z.infer<typeof CanonicalDocumentSchema>;

const CANONICAL_KEYS: ReadonlyArray<keyof CanonicalDocument> = [
  'context',
  'rules',
  'commands',
  'skills',
  'agents',
  'hooks',
  'mcp',
];

/**
 * Projects a resolved config bag down to `CanonicalDocument`. This is the
 * single place that enforces "target-private configuration does not enter
 * Canonical": any field not in `CANONICAL_KEYS` is dropped, not merely
 * ignored by convention. Accepts any keyed record (not just `ProjectConfig`'s
 * `MergedConfig`, which is CLI-package-owned) since only the seven Canonical
 * keys are ever read from it.
 */
export function toCanonicalDocument(
  config: Record<string, unknown>,
  extensionValues?: Record<string, Record<string, unknown>>,
  registry?: CapabilityRegistry,
): CanonicalDocument {
  const picked: Record<string, unknown> = {};
  for (const key of CANONICAL_KEYS) {
    if (config[key] !== undefined) {
      picked[key] = config[key];
    }
  }
<<<<<<< HEAD
  const document = CanonicalDocumentSchema.parse(picked);
  // Central defense-in-depth boundary: reject literal credentials before a
  // Canonical document reaches any Adapter's write() or leaves read().
  for (const [name, server] of Object.entries(document.mcp?.servers ?? {})) {
    assertNoLiteralCredentials(server, `Canonical MCP server "${name}"`);
  }
  return document;
=======
  if (extensionValues !== undefined) picked.extensions = extensionValues;
  if (extensionValues !== undefined && !registry) {
    throw new Error('Canonical Extension Capability values require a frozen registry');
  }
  const canonical = CanonicalDocumentSchema.parse(picked);
  return registry ? registry.validateDocument(canonical) : canonical;
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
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
