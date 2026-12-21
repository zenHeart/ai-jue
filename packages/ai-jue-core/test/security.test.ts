import { describe, expect, it } from 'vitest';
import { assertNoLiteralCredentials } from '../src/security';

describe('assertNoLiteralCredentials', () => {
  it('accepts a server with no env', () => {
    expect(() => assertNoLiteralCredentials({ command: 'node' }, 'fixture')).not.toThrow();
  });

  it('accepts an env value that references a runtime variable', () => {
    expect(() =>
      assertNoLiteralCredentials({ command: 'node', env: { TOKEN: '${API_TOKEN}' } }, 'fixture'),
    ).not.toThrow();
  });

  it("accepts Claude Code's ${user_config.KEY} Plugin injection placeholder", () => {
    expect(() =>
      assertNoLiteralCredentials(
        { command: 'node', env: { GREETING: '${user_config.GREETING}' } },
        'fixture',
      ),
    ).not.toThrow();
  });

  it('rejects a literal env value', () => {
    expect(() =>
      assertNoLiteralCredentials({ command: 'node', env: { TOKEN: 'sk-literal-value' } }, 'fixture'),
    ).toThrow('must reference a runtime environment variable');
  });

  it('rejects a credential embedded in a URL', () => {
    expect(() =>
      assertNoLiteralCredentials({ command: 'https://user:pass@example.com' }, 'fixture'),
    ).toThrow('contains a literal credential');
  });

  it('rejects a credential embedded in a query string', () => {
    expect(() =>
      assertNoLiteralCredentials({ command: 'https://example.com?api_key=abc123' }, 'fixture'),
    ).toThrow('contains a literal credential');
  });

  it('rejects plain token parameters before Canonical values reach an Adapter', () => {
    for (const query of ['?token=fixture', '?a=1&ToKeN=fixture']) {
      expect(() => assertNoLiteralCredentials(
        { url: 'https://example.invalid/' + query }, 'fixture',
      )).toThrow('contains a literal credential');
    }
    expect(() => assertNoLiteralCredentials(
      { url: 'https://example.invalid/?token=%24%7BTOKEN%7D&max_tokens=25' }, 'fixture',
    )).not.toThrow();
  });

  it('accepts runtime placeholders in credential-bearing query parameters', () => {
    expect(() =>
      assertNoLiteralCredentials(
        { command: 'https://example.com?api_key=${API_KEY}&token=${user_config.TOKEN}' },
        'fixture',
      ),
    ).not.toThrow();
  });

  it('rejects obvious literal secrets in nested Capability text', () => {
    expect(() =>
      assertNoLiteralCredentials(
        { skills: { demo: { content: "const token = 'sk-live-test-fixture';" } } },
        'Canonical document',
      ),
    ).toThrow('Canonical document.skills.demo.content contains a literal credential');
  });

  it('rejects literal secrets in nested Skill support files', () => {
    expect(() =>
      assertNoLiteralCredentials(
        { skills: { demo: { references: { 'guide.md': 'ghp_1234567890abcdef' } } } },
        'Canonical document',
      ),
    ).toThrow('Canonical document.skills.demo.references.guide.md contains a literal credential');
  });

  it('rejects UTF-8 secrets carried in base64 Skill support files', () => {
    const content = Buffer.from("const token = 'sk-live-test-fixture';", 'utf8').toString('base64');
    expect(() =>
      assertNoLiteralCredentials(
        { skills: { demo: { files: { 'nested/secret.txt': { content, encoding: 'base64' } } } } },
        'Canonical document',
      ),
    ).toThrow('Canonical document.skills.demo.files.nested/secret.txt.content contains a literal credential');
  });

  it('accepts runtime placeholders in nested Capability text and support files', () => {
    expect(() =>
      assertNoLiteralCredentials(
        {
          context: { global: 'Use ${API_TOKEN} and ${user_config.API_KEY}.' },
          skills: {
            demo: {
              content: 'Read ${TOKEN} from the environment.',
              references: { 'guide.md': 'Set ${user_config.TOKEN}.' },
            },
          },
        },
        'Canonical document',
      ),
    ).not.toThrow();
  });

  describe('headers', () => {
    it('accepts placeholder references in sensitive headers and benign non-credential headers', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'node',
            url: 'https://mcp.example.com/sse',
            headers: {
              Authorization: 'Bearer ${API_TOKEN}',
              'Proxy-Authorization': 'Basic ${BASIC_USER}:${BASIC_PASS}',
              'X-API-Key': '${user_config.API_KEY}',
              'X-Auth-Token': '${AUTH_TOKEN}',
              Cookie: 'session=${SESSION_TOKEN}',
              'Content-Type': 'application/json',
              Accept: 'text/event-stream',
              'User-Agent': 'ai-jue/1.0',
              'X-Origin': 'https://api.example.com/v1',
              'X-Max-Tokens': '4096',
              'X-Idempotency-Key': 'req-12345',
            },
          },
          'fixture',
        ),
      ).not.toThrow();
    });

    it('accepts ${user_config.KEY} inside Bearer Authorization header', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'node',
            headers: { Authorization: 'Bearer ${user_config.API_TOKEN}' },
          },
          'fixture',
        ),
      ).not.toThrow();
    });

    it('rejects a literal Bearer token in Authorization header', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'node',
            headers: { Authorization: 'Bearer sk-live-test-fixture45' },
          },
          'fixture',
        ),
      ).toThrow('header Authorization contains a literal credential');
    });

    it('rejects a non-prefixed literal token in Authorization header', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'node',
            headers: { Authorization: 'Bearer my-plain-token' },
          },
          'fixture',
        ),
      ).toThrow('header Authorization contains a literal credential');
    });

    it('rejects a literal secret in X-API-Key or Cookie header', () => {
      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', headers: { 'X-API-Key': 'plain-test-fixture' } },
          'fixture',
        ),
      ).toThrow('header X-API-Key contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', headers: { Cookie: 'session=literal-session-id' } },
          'fixture',
        ),
      ).toThrow('header Cookie contains a literal credential');
    });

    it('rejects an obvious literal secret even under an arbitrary header name', () => {
      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', headers: { 'X-Custom': 'sk-live-abc12345' } },
          'fixture',
        ),
      ).toThrow('header X-Custom contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', headers: { 'X-Vendor': 'ghp_1234567890abcdef' } },
          'fixture',
        ),
      ).toThrow('header X-Vendor contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', headers: { 'X-Custom': 'Bearer literal-token' } },
          'fixture',
        ),
      ).toThrow('header X-Custom contains a literal credential');
    });
  });

  describe('args', () => {
    it('accepts normal CLI arguments, URLs, and placeholder references', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'npx',
            args: [
              '-y',
              'mcp-remote',
              'https://mcp.example.com/sse?version=2',
              '--registry=http://203.0.113.10:4873/',
              '--locale',
              'sk-SK',
              '--no-auth',
              'server.js',
              '--api-key-env',
              'OPENAI_API_KEY',
              '--token-file',
              '/var/run/secrets/token',
              '--max-tokens=4096',
              '--api-key',
              '${API_KEY}',
              '--token=${user_config.TOKEN}',
              '--header',
              'Authorization: Bearer ${API_TOKEN}',
              '--header',
              'Authorization:Bearer ${user_config.API_TOKEN}',
              '-H',
              'X-API-Key: ${API_KEY}',
              '--header=Content-Type: application/json',
              '-e',
              'API_KEY=${API_KEY}',
              '-e',
              'API_KEY',
            ],
          },
          'fixture',
        ),
      ).not.toThrow();
    });

    it('rejects a literal credential passed via a two-arg sensitive flag', () => {
      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', args: ['server.js', '--api-key', 'plain-literal-key'] },
          'fixture',
        ),
      ).toThrow('args[2] contains a literal credential');
    });

    it('rejects a literal credential passed via --flag=value or KEY=VALUE assignment', () => {
      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', args: ['--token=plain-literal-token'] },
          'fixture',
        ),
      ).toThrow('args[0] contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          { command: 'docker', args: ['run', '-e', 'API_KEY=literal-secret', 'mcp-img'] },
          'fixture',
        ),
      ).toThrow('args[2] contains a literal credential');
    });

    it('rejects a literal credential passed via -H / --header arguments', () => {
      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'npx',
            args: ['-y', 'mcp-remote', 'https://mcp.example.com', '--header', 'Authorization: Bearer sk-live-12345'],
          },
          'fixture',
        ),
      ).toThrow('args[4] contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'npx',
            args: ['-y', 'mcp-remote', 'https://mcp.example.com', '-H', 'X-API-Key: literal-key'],
          },
          'fixture',
        ),
      ).toThrow('args[4] contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          {
            command: 'npx',
            args: ['--header=Authorization: Bearer literal-token'],
          },
          'fixture',
        ),
      ).toThrow('args[0] contains a literal credential');
    });

    it('rejects a standalone obvious literal secret in args', () => {
      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', args: ['server.js', 'sk-live-12345678'] },
          'fixture',
        ),
      ).toThrow('args[1] contains a literal credential');

      expect(() =>
        assertNoLiteralCredentials(
          { command: 'node', args: ['server.js', 'ghp_1234567890abcdef'] },
          'fixture',
        ),
      ).toThrow('args[1] contains a literal credential');
    });
  });
});
