import { describe, expect, it } from 'vitest';
import { normalizePresetPackageName } from '../src/preset-name';
import { resolvePresetPackageName } from '../src/commands/validate';

describe('preset package name', () => {
  it('normalizes short and prefixed names identically', () => {
    expect(normalizePresetPackageName('demo')).toBe('jue-preset-demo');
    expect(normalizePresetPackageName('jue-preset-demo')).toBe('jue-preset-demo');
    expect(resolvePresetPackageName).toBe(normalizePresetPackageName);
  });
});
