import { ConfigSchema } from '../src/config';
import { mergeConfigWithLayeredContext } from '../src/merge';
import { describe, it, expect } from 'vitest';
import { normalizeConfig } from '../src/normalize';

describe('normalizeConfig', () => {
  it('preserves the distinction between omitted and explicitly empty sections', () => {
    const sections = { commands: {}, rules: {}, agents: {}, hooks: {}, skills: {} };
    const normalized = normalizeConfig({});
    for (const section of Object.keys(sections)) expect(normalized).not.toHaveProperty(section);
    expect(normalizeConfig(sections)).toMatchObject(sections);
  });

  it('leaves provider selection to explicit target settings', () => {
    const tools = { openclaw: { bundleAdapter: 'ai-jue-adapter-claude' } };
    expect(normalizeConfig({ tools }).tools).toEqual(tools);
  });

  it('normalizes commands/hooks/agents/skills/rules to canonical fields', () => {
    const normalized = normalizeConfig({
      rules: {
        style: {
          prompt: 'Use strict typing',
        },
      },
      skills: {
        review: {
          prompt: 'Return the skill marker',
        },
      },
      commands: {
        explain: {
          content: 'Explain the skill metadata',
        },
      },
      hooks: {
        'pre-commit': {
          script: 'npm test',
          tools: ['Edit', ' Read '],
        },
        'post-edit': [
          {
            script: 'npm run lint',
            tools: [' Edit ', 'Write'],
          },
        ],
      },
      agents: {
        reviewer: {
          content: 'Return the agent marker',
          skills: ['review-skill'],
        },
      },
    } as any);

    expect(normalized.rules?.style?.content).toBe('Use strict typing');
    expect(normalized.skills?.review?.content).toBe('Return the skill marker');
    expect(normalized.skills?.review?.prompt).toBe('Return the skill marker');
    expect(normalized.commands?.explain?.prompt).toBe('Explain the skill metadata');
    expect(normalized.commands?.explain?.content).toBe('Explain the skill metadata');
    expect(normalized.rules?.style?.prompt).toBe('Use strict typing');
    expect(normalized.hooks?.['pre-commit']).toEqual({
      script: 'npm test',
      tools: ['Edit', 'Read'],
    });
    expect(normalized.hooks?.['post-edit']).toEqual([
      {
        script: 'npm run lint',
        tools: ['Edit', 'Write'],
      },
    ]);
    expect(normalized.agents?.reviewer?.prompt).toBe('Return the agent marker');
    expect(normalized.agents?.reviewer?.content).toBe('Return the agent marker');
    expect(normalized.agents?.reviewer?.skills).toEqual(['review-skill']);
    expect(normalized.context?.global).toBe('');
  });

  it('rejects a top-level collection without a Canonical capability', () => {
    expect(() => ConfigSchema.parse({ prompts: { demo: { content: 'Unused' } } })).toThrow(/prompts/);
  });

  it.each(['skills', 'commands', 'rules', 'agents'])('applies a later %s body without mutating either source', section => {
    const base = { [section]: { demo: { content: 'first', description: 'keep' } } };
    const update = { [section]: { demo: { prompt: 'second' } } };
    const merged = mergeConfigWithLayeredContext(base, update);
    expect(merged[section].demo).toEqual({ content: 'second', prompt: 'second', description: 'keep' });
    expect(base[section].demo.content).toBe('first');
    expect(update[section].demo).not.toHaveProperty('content');
  });
});
