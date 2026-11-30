const CREDENTIAL_IN_URL = /:\/\/[^/@\s"]+:[^/@\s"]+@/;
const CREDENTIAL_IN_QUERY = /[?&](?:access_?token|api_?key|auth|password|secret)=/i;
const SENSITIVE_HEADER =
  /^(?:authorization|proxy-authorization|x-api-key|api[-_]?key|access[-_]?token|auth|password|secret)$/i;
const RUNTIME_REFERENCE = /\$\{(?:env:)?[A-Z_][A-Z0-9_]*\}|\$\{user_config\.[A-Za-z_][A-Za-z0-9_]*\}/;
// `${VAR}` is a runtime environment variable reference. `${user_config.KEY}`
// is Claude Code's Plugin userConfig injection syntax (resolved from
// declared Plugin config at load time, not a literal secret) — confirmed
// against a real fixture in JUE-106; both are legitimate non-literal
// placeholders, never a value Jue should reject as a credential.
const PLACEHOLDER_SOURCE = String.raw`\$\{(?:[A-Z_][A-Z0-9_]*|user_config\.[A-Za-z_][A-Za-z0-9_]*)\}`;
const NON_LITERAL_PLACEHOLDER = new RegExp(`^${PLACEHOLDER_SOURCE}$`);
const AUTH_SCHEME_PLACEHOLDER = new RegExp(
  `^(?:Bearer|Basic|Token|Api[-_]?Key|Bot|OAuth|Key|SSWS)\\s+${PLACEHOLDER_SOURCE}(?::${PLACEHOLDER_SOURCE})?$`,
  'i',
);
const COOKIE_PAIR_PLACEHOLDER = new RegExp(`^[A-Za-z0-9_.-]+=${PLACEHOLDER_SOURCE}$`);
const AUTH_SCHEME_LITERAL_VALUE = /^(?:Bearer|Basic)\s+(\S+)$/i;

const SENSITIVE_HEADER_NAME =
  /(?:^|[-_])(?:authorization|cookie|secret|password|passwd|credential)(?:$|[-_])|(?:^|[-_])(?:auth|(?:api|access|auth|secret|private|subscription)[-_]?key|token)$/;

const SENSITIVE_ARG_NAME =
  /(?:^|[-_])(?:authorization|auth|cookie|(?:api|access|auth|secret|private|subscription)[-_]?key|token|secret|password|passwd|credential)$/;

const BOOLEAN_ARG_PREFIX = /^(?:no|disable|enable|skip|without|use|require|allow)[-_]/;

const OBVIOUS_SECRET_PATTERNS: ReadonlyArray<RegExp> = [
  // OpenAI / Anthropic / Stripe / MiniMax / generic `sk-` keys (excludes 2-char locales like `sk-SK`).
  /\bsk-(?:(?:live|test|proj|ant|or|svcacct)[-_][A-Za-z0-9_-]{3,}|[A-Za-z0-9_-]{8,})\b/,
  // Underscore-delimited live/test keys (e.g. `sk_live_...`, `pk_live_...`, `rk_live_...`).
  /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{6,}\b/,
  // GitHub personal, OAuth, and fine-grained tokens.
  /\b(?:gh[pousr]_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,})\b/,
  // GitLab tokens.
  /\bgl(?:pat|oas|rt)-[A-Za-z0-9_-]{8,}\b/,
  // Slack tokens.
  /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/,
  // AWS access key IDs.
  /\bA(?:KIA|SIA)[0-9A-Z]{16}\b/,
  // Google API keys.
  /\bAIza[0-9A-Za-z_-]{20,}\b/,
  // npm and HuggingFace access tokens.
  /\b(?:npm|hf)_[A-Za-z0-9]{16,}\b/,
  // Compact JWT (`header.payload.signature`).
  /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  // PEM private key blocks.
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
];

function normalizeKeyName(raw: string): string {
  return raw
    .replace(/^-+/, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase();
}

function isSensitiveHeaderName(name: string): boolean {
  return SENSITIVE_HEADER_NAME.test(normalizeKeyName(name));
}

function isSensitiveArgName(raw: string): boolean {
  const normalized = normalizeKeyName(raw);
  if (BOOLEAN_ARG_PREFIX.test(normalized)) return false;
  return SENSITIVE_ARG_NAME.test(normalized);
}

/**
<<<<<<< HEAD
 * Checks whether a value bound for a credential-bearing field references a
 * runtime placeholder (`${VAR}` or `${user_config.KEY}`) instead of a literal
 * secret, including scheme-prefixed forms like `Bearer ${API_TOKEN}`.
 */
function isSafeCredentialValue(
  value: string,
  options: { allowCookiePairs?: boolean } = {},
): boolean {
  const trimmed = value.trim();
  if (NON_LITERAL_PLACEHOLDER.test(trimmed) || AUTH_SCHEME_PLACEHOLDER.test(trimmed)) {
    return true;
  }
  if (options.allowCookiePairs && trimmed.length > 0) {
    const pairs = trimmed
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean);
    return pairs.length > 0 && pairs.every((pair) => COOKIE_PAIR_PLACEHOLDER.test(pair));
  }
  return false;
}

/**
 * Detects unmistakable literal secrets (known key prefixes, JWTs, PEM blocks,
 * or `Bearer`/`Basic` values whose token is not a runtime placeholder) even
 * when carried under an innocuous header name or positional CLI argument.
 */
function hasObviousLiteralSecret(value: string): boolean {
  const trimmed = value.trim();
  if (NON_LITERAL_PLACEHOLDER.test(trimmed)) return false;

  for (const pattern of OBVIOUS_SECRET_PATTERNS) {
    if (pattern.test(value)) return true;
  }

  if (AUTH_SCHEME_LITERAL_VALUE.test(trimmed) && !AUTH_SCHEME_PLACEHOLDER.test(trimmed)) {
    return true;
  }

  return false;
}

function parseHeaderString(raw: string): { name: string; value: string } | null {
  const match = /^([A-Za-z][A-Za-z0-9_-]*):\s*(.*)$/.exec(raw.trim());
  if (!match) return null;
  // Exclude URL schemes (`https://...`) and Windows drive paths (`C:\...`).
  if (match[2].startsWith('//') || match[2].startsWith('\\')) return null;
  return { name: match[1], value: match[2] };
}

function parseStandaloneHeaderString(raw: string): { name: string; value: string } | null {
  const match = /^([A-Za-z][A-Za-z0-9_-]*):\s+(.+)$/.exec(raw.trim());
  if (match) {
    return { name: match[1], value: match[2] };
  }
  // `mcp-remote` documents `Authorization:Bearer ...` without a space after `:`.
  const compactAuth = /^(authorization):(\S.*)$/i.exec(raw.trim());
  if (compactAuth && !compactAuth[2].startsWith('//')) {
    return { name: compactAuth[1], value: compactAuth[2] };
  }
  return null;
}

function assertSafeHeaderValue(name: string, headerValue: unknown, headerLocation: string): void {
  if (isSensitiveHeaderName(name)) {
    const allowCookiePairs = normalizeKeyName(name).endsWith('cookie');
    if (
      typeof headerValue !== 'string' ||
      !isSafeCredentialValue(headerValue, { allowCookiePairs })
    ) {
      throw new Error(`${headerLocation} contains a literal credential`);
    }
    return;
  }
  if (typeof headerValue === 'string' && hasObviousLiteralSecret(headerValue)) {
    throw new Error(`${headerLocation} contains a literal credential`);
  }
}

function assertSafeArgs(args: unknown[], location: string): void {
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (typeof arg !== 'string') continue;

    // 1. Two-arg HTTP header flag: `-H "Authorization: Bearer ..."` / `--header "..."`
    if (arg === '-H' || /^--headers?$/i.test(arg)) {
      const next = args[i + 1];
      if (typeof next === 'string') {
        const parsedHeader = parseHeaderString(next);
        if (parsedHeader) {
          assertSafeHeaderValue(parsedHeader.name, parsedHeader.value, `${location} args[${i + 1}]`);
          i += 1;
          continue;
        }
      }
    }

    // 2. Single-arg HTTP header assignment: `-H=...` / `--header=...`
    const headerAssign = /^(?:-H|--headers?)=(.+)$/i.exec(arg);
    if (headerAssign && (arg.startsWith('-H=') || arg.startsWith('--'))) {
      const parsedHeader = parseHeaderString(headerAssign[1]);
      if (parsedHeader) {
        assertSafeHeaderValue(parsedHeader.name, parsedHeader.value, `${location} args[${i}]`);
        continue;
      }
    }

    // 3. Standalone header string inside args (e.g. `Authorization: Bearer ...`).
    const standaloneHeader = parseStandaloneHeaderString(arg);
    if (standaloneHeader && isSensitiveHeaderName(standaloneHeader.name)) {
      assertSafeHeaderValue(standaloneHeader.name, standaloneHeader.value, `${location} args[${i}]`);
      continue;
    }

    // 4. Single-arg `KEY=VALUE` / `--flag=VALUE` assignment with a sensitive key.
    const assignment = /^(--?[A-Za-z][A-Za-z0-9_-]*|[A-Za-z_][A-Za-z0-9_-]*)=(.*)$/.exec(arg);
    if (assignment && isSensitiveArgName(assignment[1])) {
      const allowCookiePairs = normalizeKeyName(assignment[1]).endsWith('cookie');
      if (!isSafeCredentialValue(assignment[2], { allowCookiePairs })) {
        throw new Error(`${location} args[${i}] contains a literal credential`);
      }
      continue;
    }

    // 5. Two-arg sensitive flag + value pair: `--api-key <value>`.
    if (/^--?[A-Za-z][A-Za-z0-9_-]*$/.test(arg) && isSensitiveArgName(arg)) {
      const next = args[i + 1];
      if (typeof next === 'string' && !next.startsWith('-')) {
        const allowCookiePairs = normalizeKeyName(arg).endsWith('cookie');
        if (!isSafeCredentialValue(next, { allowCookiePairs })) {
          throw new Error(`${location} args[${i + 1}] contains a literal credential`);
        }
        i += 1;
        continue;
      }
    }

    // 6. Positional or arbitrary argument containing an obvious literal secret.
    if (hasObviousLiteralSecret(arg)) {
      throw new Error(`${location} args[${i}] contains a literal credential`);
    }
  }
}

/**
 * Rejects literal credentials in a value bound for Canonical, native write
 * output, or a lock file: no credential embedded in a URL or query string;
 * any `env` map's values must reference a runtime environment variable
 * (`${VAR}`) or target config placeholder (`${user_config.KEY}`); sensitive
 * `headers` and `args` flags must likewise reference placeholders rather than
 * literal secrets; and obvious secret tokens are rejected in any header or
 * argument. Shared by Capability Source resolution, Canonical projection, and
 * every Adapter's `read()` and `write()` so read and write paths enforce the
 * same rule instead of drifting apart.
=======
 * Rejects literal credentials in a value bound for Canonical or a lock file:
 * no credential embedded in a URL or query string, sensitive headers and any
 * `env` map's values must reference a runtime environment variable (`${VAR}`)
 * or a target's own templated config placeholder (e.g. Claude Code's
 * `${user_config.KEY}`) rather than carry a literal secret. Shared by
 * Capability Source resolution and every Adapter's `read()` so both paths
 * enforce the same rule instead of drifting apart.
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
 */
export function assertNoLiteralCredentials(value: unknown, location: string): void {
  const serialized = JSON.stringify(value) ?? '';
  if (CREDENTIAL_IN_URL.test(serialized) || CREDENTIAL_IN_QUERY.test(serialized)) {
    throw new Error(`${location} contains a literal credential`);
  }
  if (typeof value === 'string' && hasObviousLiteralSecret(value)) {
    throw new Error(`${location} contains a literal credential`);
  }
  const record =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const env =
    record.env && typeof record.env === 'object' && !Array.isArray(record.env)
      ? (record.env as Record<string, unknown>)
      : {};
  for (const [name, envValue] of Object.entries(env)) {
    if (typeof envValue !== 'string' || !NON_LITERAL_PLACEHOLDER.test(envValue)) {
      throw new Error(`${location} env ${name} must reference a runtime environment variable`);
    }
  }
  const headers =
    record.headers && typeof record.headers === 'object' && !Array.isArray(record.headers)
      ? (record.headers as Record<string, unknown>)
      : {};
  for (const [name, headerValue] of Object.entries(headers)) {
<<<<<<< HEAD
    assertSafeHeaderValue(name, headerValue, `${location} header ${name}`);
  }
  if (Array.isArray(record.args)) {
    assertSafeArgs(record.args, location);
=======
    if (
      SENSITIVE_HEADER.test(name) &&
      (typeof headerValue !== 'string' || !RUNTIME_REFERENCE.test(headerValue))
    ) {
      throw new Error(`${location} header ${name} must reference a runtime environment variable`);
    }
>>>>>>> f5d140e (feat: complete extensible capability runtime and docs)
  }
}
