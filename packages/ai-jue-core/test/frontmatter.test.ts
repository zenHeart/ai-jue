import { describe, expect, it } from 'vitest';
import { parseFrontmatter, splitFrontmatter } from '../src/frontmatter';

describe('splitFrontmatter', () => {
  it('splits YAML frontmatter from the body', () => {
    const result = splitFrontmatter('---\nname: demo\n---\nBody text.\n');
    expect(result).toEqual({ frontmatterText: 'name: demo', body: 'Body text.\n' });
  });

  it('returns no frontmatter for content without a leading fence', () => {
    expect(splitFrontmatter('Just body text.')).toEqual({
      frontmatterText: null,
      body: 'Just body text.',
    });
  });

  it('returns no frontmatter when the closing fence is missing', () => {
    const raw = '---\nname: demo\nBody text without a closing fence.';
    expect(splitFrontmatter(raw)).toEqual({ frontmatterText: null, body: raw });
  });

  it('recognizes an empty frontmatter block at EOF', () => {
    expect(splitFrontmatter('---\n---')).toEqual({ frontmatterText: '', body: '' });
    expect(splitFrontmatter('---\n---\n')).toEqual({ frontmatterText: '', body: '' });
  });
});

describe('parseFrontmatter', () => {
  it('normalizes BOM and CRLF while preserving body whitespace', () => {
    expect(parseFrontmatter('\uFEFF---\r\nname: demo\r\n---\r\n  Body text.  \r\n')).toEqual({
      frontmatterText: 'name: demo',
      body: '  Body text.  \n',
      attributes: { name: 'demo' },
    });
  });

  it('returns empty attributes for empty frontmatter', () => {
    expect(parseFrontmatter('---\n---\nBody')).toEqual({
      frontmatterText: '',
      body: 'Body',
      attributes: {},
    });
    expect(parseFrontmatter('---\n---')).toEqual({
      frontmatterText: '',
      body: '',
      attributes: {},
    });
  });

  it('fails closed on invalid YAML without echoing source content', () => {
    const secret = 'fake-secret-value-test-fixture';
    let message = '';
    try {
      parseFrontmatter(`---\napiToken: [${secret}\n---\nBody`);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toContain('Invalid YAML frontmatter');
    expect(message).not.toContain(secret);
  });

  it.each([
    ['sequence', '- one\n- two'],
    ['timestamp', '2024-01-01'],
    ['null', 'null'],
    ['tilde null', '~'],
    ['binary', '!!binary aGVsbG8='],
    ['set', '!!set\n? one'],
  ])('rejects %s root nodes as non-mapping frontmatter', (_label, yamlText) => {
    expect(() => parseFrontmatter(`---\n${yamlText}\n---\nBody`)).toThrow(
      /Invalid YAML frontmatter|YAML frontmatter must be a mapping/,
    );
  });
});
