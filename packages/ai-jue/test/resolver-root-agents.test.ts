import { describe, it, expect } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveFinalConfig } from '../src/resolver';

describe('resolveFinalConfig root AGENTS.md auto injection', () => {
  it('injects root AGENTS.md into context.global when present', async () => {
    const originalCwd = process.cwd();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-root-agents-'));
    fs.writeFileSync(path.join(tempDir, 'AGENTS.md'), 'Root Agents Content');

    try {
      process.chdir(tempDir);
      const config = await resolveFinalConfig({} as any);
      expect(config.context?.global).toContain('Root Agents Content');
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('strips AI-JUE managed blocks from root AGENTS.md before injection', async () => {
    const originalCwd = process.cwd();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-strip-managed-'));
    const agentsContent = [
      '# User Guidelines',
      '',
      'Custom project rules here.',
      '',
      '<!-- AI-JUE:START -->',
      '# Old Preset Content',
      'This should be stripped.',
      '<!-- AI-JUE:END -->',
    ].join('\n');
    fs.writeFileSync(path.join(tempDir, 'AGENTS.md'), agentsContent);

    try {
      process.chdir(tempDir);
      const config = await resolveFinalConfig({} as any);
      const globalContext = String(config.context?.global || '');
      expect(globalContext).toContain('User Guidelines');
      expect(globalContext).toContain('Custom project rules here.');
      expect(globalContext).not.toContain('Old Preset Content');
      expect(globalContext).not.toContain('This should be stripped.');
      expect(globalContext).not.toContain('AI-JUE:START');
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('skips root AGENTS.md when it contains only an AI-JUE managed block', async () => {
    const originalCwd = process.cwd();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-only-managed-'));
    const agentsContent = [
      '<!-- AI-JUE:START -->',
      '# Preset Content Only',
      '<!-- AI-JUE:END -->',
    ].join('\n');
    fs.writeFileSync(path.join(tempDir, 'AGENTS.md'), agentsContent);

    try {
      process.chdir(tempDir);
      const config = await resolveFinalConfig({
        context: { global: 'From Config' },
      } as any);
      const globalContext = String(config.context?.global || '');
      expect(globalContext).not.toContain('Preset Content Only');
      expect(globalContext).toContain('From Config');
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('does not opt a project into an installed Preset', async () => {
    const originalCwd = process.cwd();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-default-preset-'));

    try {
      process.chdir(tempDir);
      const config = await resolveFinalConfig({
        language: 'en',
      } as any);
      const globalContext = String(config.context?.global || '');
      expect(globalContext).toBe('');
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('layers AGENTS context in stable priority order', async () => {
    const originalCwd = process.cwd();
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-jue-layered-agents-'));
    fs.mkdirSync(path.join(tempDir, '.agents'), { recursive: true });
    fs.writeFileSync(path.join(tempDir, '.agents', 'AGENTS.md'), 'Local AI Agents');
    fs.writeFileSync(path.join(tempDir, 'AGENTS.md'), 'Root Agents');

    try {
      process.chdir(tempDir);
      const config = await resolveFinalConfig({
        presets: ['internal'],
        language: 'en',
        context: {
          global: 'Config Agents',
        },
      } as any);

      const globalContext = String(config.context?.global || '');
      expect(globalContext).toContain('Agentic SDLC Meta-Rules (English Version)');
      expect(globalContext).toContain('ai-jue Internal Governance');
      expect(globalContext).not.toContain('Local AI Agents');
      expect(globalContext).toContain('Root Agents');
      expect(globalContext.match(/Config Agents/g)).toHaveLength(1);

      expect(globalContext.indexOf('Agentic SDLC Meta-Rules (English Version)')).toBeLessThan(
        globalContext.indexOf('ai-jue Internal Governance'),
      );
      expect(globalContext.indexOf('ai-jue Internal Governance')).toBeLessThan(
        globalContext.indexOf('Root Agents'),
      );
      expect(globalContext.indexOf('Root Agents')).toBeLessThan(
        globalContext.indexOf('Config Agents'),
      );
    } finally {
      process.chdir(originalCwd);
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
