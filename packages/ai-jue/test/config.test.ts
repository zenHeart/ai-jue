import { mkdtempSync, rmdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Use vi.hoisted to define mocks that need to be accessed in vi.mock
const { searchMock } = vi.hoisted(() => {
    return { searchMock: vi.fn() };
});

vi.mock('cosmiconfig', () => ({
    cosmiconfig: () => ({
        search: searchMock
    })
}));

import { ConfigError, ConfigSchema, loadConfig } from '../src/config';

async function captureConfigError(promise: Promise<unknown>): Promise<ConfigError> {
    const error = await promise.then(() => null, (caught) => caught);
    expect(error).toBeInstanceOf(ConfigError);
    expect((error as ConfigError).exitCode).toBe(1);
    return error as ConfigError;
}

describe('loadConfig', () => {
    beforeEach(() => {
        vi.resetAllMocks();
        // Control the cosmiconfig search result through searchMock.
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should return empty object if no config found', async () => {
        searchMock.mockResolvedValue(null);
        const root = mkdtempSync(join(tmpdir(), 'jue-empty-'));
        try {
            expect(await loadConfig(root)).toEqual({});
        } finally {
            rmdirSync(root);
        }
    });

    it('should fail closed when configuration discovery throws without echoing secrets', async () => {
        const secret = 'fake-secret-value-test-fixture';
        const cause = new SyntaxError(`Unexpected token in JSON: {"apiToken":"${secret}"}`);
        searchMock.mockRejectedValue(cause);

        const error = await captureConfigError(loadConfig());
        expect(error.cause).toBe(cause);
        expect(error.message).toContain('Unable to load configuration');
        expect(error.message).toContain('SyntaxError');
        expect(error.message).not.toContain(secret);
    });

    it('should not echo secret-like error names or codes', async () => {
        const cause = new Error('safe message');
        cause.name = 'fakeSecretValue';
        (cause as Error & { code?: string }).code = 'FAKE_SECRET_CODE';
        searchMock.mockRejectedValue(cause);

        const error = await captureConfigError(loadConfig());
        expect(error.message).toContain('Error');
        expect(error.message).not.toContain('fakeSecretValue');
        expect(error.message).not.toContain('FAKE_SECRET_CODE');
    });

    it('should fail closed when a configuration function throws without echoing its message', async () => {
        const cause = new Error('config function failed with fake-secret-value-test-fixture');
        searchMock.mockResolvedValue({
            filepath: '/project/jue.config.js',
            config: () => { throw cause; },
        });

        const error = await captureConfigError(loadConfig());
        expect(error.cause).toBe(cause);
        expect(error.message).toContain('Unable to evaluate configuration');
        expect(error.message).toContain('/project/jue.config.js');
        expect(error.message).not.toContain('fake-secret-value-test-fixture');
    });

    it('should fail closed when an async configuration function rejects', async () => {
        const cause = new Error('async config failed');
        searchMock.mockResolvedValue({
            filepath: '/project/jue.config.js',
            config: async () => { throw cause; },
        });

        const error = await captureConfigError(loadConfig());
        expect(error.cause).toBe(cause);
        expect(error.message).toContain('Unable to evaluate configuration');
    });

    it('should return validated config if valid', async () => {
        searchMock.mockResolvedValue({
            config: {
                presets: ['base'],
                mcp: {
                    servers: {
                        local: {
                            command: 'npx',
                            scope: 'project',
                            autoApprove: ['read']
                        }
                    }
                },
                hooks: {
                    'pre-tool-use': {
                        script: 'npm test',
                        matcher: 'Edit',
                        async: true
                    }
                }
            }
        });
        const config = await loadConfig();
        expect(config).toEqual({
            presets: ['base'],
            mcp: {
                servers: {
                    local: {
                        command: 'npx',
                        scope: 'project',
                        autoApprove: ['read']
                    }
                }
            },
            hooks: {
                'pre-tool-use': {
                    script: 'npm test',
                    matcher: 'Edit',
                    async: true
                }
            }
        });
    });

    it('reports a misplaced MCP map without printing the supplied settings', async () => {
        searchMock.mockResolvedValue({ config: { mcp: { servers: {}, 'private-marker': {} } } });
        const error = await captureConfigError(loadConfig());
        expect(error.message).toContain('servers');
        expect(error.message).not.toContain('private-marker');
    });

    it('should fail validation for invalid config', async () => {
        searchMock.mockResolvedValue({
            config: {
                presets: 'not-an-array' // Should be array
            }
        });

        const error = await captureConfigError(loadConfig());
        expect(error.message).toContain('Configuration validation failed');
    });

    it('should fail when preset and presets are both provided', async () => {
        searchMock.mockResolvedValue({
            config: {
                preset: 'base',
                presets: ['react']
            }
        });

        await expect(loadConfig()).rejects.toMatchObject({
            name: 'ConfigError',
            exitCode: 1,
            message: expect.stringContaining('Configuration validation failed'),
        });
    });

    it('should fail fast on unknown top-level capability fields', async () => {
        searchMock.mockResolvedValue({
            config: {
                presets: ['base'],
                bugbot: {
                    enabled: true
                }
            }
        });

        const error = await captureConfigError(loadConfig());
        expect(error.message).toContain('Unknown top-level capability field "bugbot"');
    });

    it('should accept targets.<adapter>.artifact selection', async () => {
        searchMock.mockResolvedValue({
            config: {
                presets: ['ai-assets'],
                targets: {
                    'claude-code': { artifact: 'plugin' },
                    openclaw: { artifact: 'compatible-bundle' },
                    hermes: { artifact: 'workspace' },
                },
            },
        });
        const config = await loadConfig();
        expect(config.targets).toEqual({
            'claude-code': { artifact: 'plugin' },
            openclaw: { artifact: 'compatible-bundle' },
            hermes: { artifact: 'workspace' },
        });
    });

    it('should expose only project and user apply scopes', () => {
        expect(ConfigSchema.safeParse({ targets: { claude: { scope: 'project' } } }).success).toBe(true);
        expect(ConfigSchema.safeParse({ targets: { claude: { scope: 'user' } } }).success).toBe(true);
        expect(ConfigSchema.safeParse({ targets: { claude: { scope: 'local' } } }).success).toBe(false);
    });

    it('should accept namespaced Extension Capability references', () => {
        expect(ConfigSchema.safeParse({
            capabilities: {
                release: {
                    source: 'file:./release.json',
                    type: 'acme/release',
                },
            },
        }).success).toBe(true);
        expect(ConfigSchema.safeParse({
            capabilities: {
                release: {
                    source: 'file:./release.json',
                    type: 'Acme/release',
                },
            },
        }).success).toBe(false);
    });

    it.each(['commands', 'rules', 'skills', 'agents'])(
        'should reject %s capabilities without an executable body',
        (section) => {
            const result = ConfigSchema.safeParse({
                [section]: {
                    empty: {
                        description: 'Metadata only'
                    }
                }
            });

            expect(result.success).toBe(false);
        }
    );

    it('should accept one-or-many canonical hook definitions and reject tool-native arrays', () => {
        expect(ConfigSchema.safeParse({
            hooks: {
                PostToolUse: [
                    { script: 'npm test', matcher: 'Edit' },
                    { script: 'npm run lint', async: true }
                ]
            }
        }).success).toBe(true);

        expect(ConfigSchema.safeParse({
            hooks: {
                PostToolUse: [
                    {
                        matcher: 'Edit',
                        hooks: [{ type: 'command', command: 'npm test' }]
                    }
                ]
            }
        }).success).toBe(false);
    });
});
