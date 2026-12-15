import type { MergedConfig } from './config';

const BODY_SECTIONS = ['rules', 'commands', 'agents', 'skills'] as const;

/** Align file bodies and inline prompts before merging layers, keeping attachments intact. */
export function normalizeBodies(layer: MergedConfig): MergedConfig {
  const result = { ...layer };
  for (const section of BODY_SECTIONS) {
    const items = layer[section];
    if (!items) continue;
    result[section] = Object.fromEntries(Object.entries(items).map(([name, asset]) => {
      const { content, prompt } = asset;
      if (prompt !== undefined && content !== undefined && prompt !== content)
        throw new Error('Conflicting prompt and content in ' + section + '.' + name);
      const body = content ?? prompt;
      return [name, body === undefined ? asset : { ...asset, content: body, prompt: body }];
    }));
  }
  return result;
}

function normalizeHook<T extends { tools?: string[] }>(hook: T): T {
  if (!Array.isArray(hook.tools)) return hook;
  return { ...hook, tools: hook.tools.map(tool => String(tool).trim()).filter(Boolean) };
}

/** Normalize the resolved view without changing a reusable input or cached preset. */
export function normalizeConfig(config: MergedConfig): MergedConfig {
  const result = normalizeBodies(config);
  const hooks = Object.fromEntries(Object.entries(config.hooks ?? {}).map(([name, hook]) => [
    name, typeof hook === 'string' ? hook : Array.isArray(hook) ? hook.map(normalizeHook) : normalizeHook(hook),
  ]));
  const skills = result.skills ?? {};
  for (const [name, skill] of Object.entries(skills)) {
    for (const field of ['allowed-tools', 'allowedTools'] as const) {
      const value: unknown = skill[field];
      if (typeof value === 'string')
        skills[name] = { ...skills[name], [field]: value.split(',').map(tool => tool.trim()).filter(Boolean) };
    }
  }
  return {
    ...result, context: { ...config.context, global: config.context?.global ?? '' },
    rules: result.rules ?? {}, commands: result.commands ?? {}, agents: result.agents ?? {},
    skills, hooks, tools: config.tools ?? {},
  };
}
