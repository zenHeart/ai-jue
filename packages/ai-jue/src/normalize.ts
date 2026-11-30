import { MergedConfig } from './config';

function toObject(value: any): Record<string, any> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/**
 * Migrates the pre-registry bundle selector into the explicit provider
 * reference consumed by an Adapter. The migration is target-agnostic and
 * runs while the merged config is still target-private. It keeps existing
 * projects working without making the OpenClaw Adapter understand a legacy
 * selector.
 */
function migrateLegacyArtifactProviders(
  tools: Record<string, any>,
  hasHooks: boolean,
): void {
  for (const value of Object.values(tools)) {
    const targetTools = toObject(value);
    if (!Object.prototype.hasOwnProperty.call(targetTools, 'bundleFormat')) continue;

    const legacy = targetTools.bundleFormat;
    if (typeof legacy !== 'string') {
      throw new Error('Legacy tools.bundleFormat must be a string');
    }
    const format = legacy.trim().toLowerCase() || 'auto';
    const selected = format === 'auto'
      ? (hasHooks ? 'codex' : 'claude')
      : format;
    if (!['claude', 'codex', 'cursor'].includes(selected)) {
      throw new Error(
        `Legacy tools.bundleFormat must be one of: auto, claude, codex, cursor; received "${format}"`,
      );
    }
    if (targetTools.bundleAdapter === undefined) {
      targetTools.bundleAdapter = `ai-jue-adapter-${selected}`;
    }
    delete targetTools.bundleFormat;
  }
}

/**
 * Standardizes the configuration object to ensure consistent property access
 * across different adapters and commands.
 * 
 * Key transformations:
 * - Ensures all major asset categories (rules, commands, etc.) are objects.
 * - Maps 'content' field to 'prompt' for commands and agents if prompt is missing.
 * - Flattens hook objects to their script strings.
 * - Guarantees context.global is a string.
 * 
 * @param config - The raw merged configuration
 * @returns A standardized configuration object
 */
export function normalizeConfig(config: MergedConfig): MergedConfig {
  const context = toObject(config.context);
  const prompts = toObject(config.prompts);
  const rules = toObject(config.rules);
  const skills = toObject(config.skills);
  const commands = toObject(config.commands);
  const agents = toObject(config.agents);
  const hooks = toObject(config.hooks);
  const tools = toObject(config.tools);

  const normalized: MergedConfig = {
    ...config,
    context,
    prompts,
    rules,
    skills,
    commands,
    agents,
    hooks,
    tools,
  };

  migrateLegacyArtifactProviders(tools, Object.keys(hooks).length > 0);

  if (typeof context.global !== 'string') {
    context.global = '';
  }

  for (const [name, value] of Object.entries(prompts)) {
    const promptEntry = toObject(value);
    if (!promptEntry.content && typeof promptEntry.prompt === 'string') {
      promptEntry.content = promptEntry.prompt;
    }
    if (!promptEntry.prompt && typeof promptEntry.content === 'string') {
      promptEntry.prompt = promptEntry.content;
    }
    prompts[name] = promptEntry;
  }

  for (const [name, cmd] of Object.entries(commands)) {
    const command = toObject(cmd);
    if (!command.prompt && typeof command.content === 'string') {
      command.prompt = command.content;
    }
    if (!command.content && typeof command.prompt === 'string') {
      command.content = command.prompt;
    }
    commands[name] = command;
  }

  for (const [name, value] of Object.entries(rules)) {
    const rule = toObject(value);
    if (!rule.content && typeof rule.prompt === 'string') {
      rule.content = rule.prompt;
    }
    if (!rule.prompt && typeof rule.content === 'string') {
      rule.prompt = rule.content;
    }
    rules[name] = rule;
  }

  for (const [name, value] of Object.entries(skills)) {
    const skill = toObject(value);
    if (!skill.content && typeof skill.prompt === 'string') {
      skill.content = skill.prompt;
    }
    if (!skill.prompt && typeof skill.content === 'string') {
      skill.prompt = skill.content;
    }
    for (const field of ['allowed-tools', 'allowedTools']) {
      if (typeof skill[field] === 'string') {
        skill[field] = skill[field]
          .split(',')
          .map((tool: string) => tool.trim())
          .filter(Boolean);
      }
    }
    skills[name] = skill;
  }

  for (const [name, value] of Object.entries(hooks)) {
    const hook = value as any;
    if (typeof hook === 'string') {
      hooks[name] = hook;
      continue;
    }

    if (Array.isArray(hook)) {
      hooks[name] = hook.map((item) => {
        const normalizedHook = { ...toObject(item) };
        if (Array.isArray(normalizedHook.tools)) {
          normalizedHook.tools = normalizedHook.tools
            .map((tool: unknown) => String(tool).trim())
            .filter(Boolean);
        }
        return normalizedHook;
      });
      continue;
    }

    if (typeof hook === 'object' && hook) {
      const normalizedHook = { ...hook };
      if (Array.isArray(normalizedHook.tools)) {
        normalizedHook.tools = normalizedHook.tools
          .map((tool: unknown) => String(tool).trim())
          .filter(Boolean);
      }
      hooks[name] = normalizedHook;
    }
  }

  for (const [name, rawAgent] of Object.entries(agents)) {
    const agent = toObject(rawAgent);
    if (!agent.prompt && typeof agent.content === 'string') {
      agent.prompt = agent.content;
    }
    if (!agent.content && typeof agent.prompt === 'string') {
      agent.content = agent.prompt;
    }
    agents[name] = agent;
  }

  return normalized;
}
