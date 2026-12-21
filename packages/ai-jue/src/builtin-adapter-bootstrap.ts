/**
 * Generated from official Adapters for installation and read-only inventory
 * without executing project code. Keep it in sync with the built-in
 * Extension exports via adapter-discovery.test.ts.
 */
export interface BuiltinAdapterBootstrap {
  packageName: string;
  discovery: readonly string[];
  skillRoots: readonly NonNullable<import('ai-jue-core').AdapterMetadata['skillRoots']>[];
}

export const BUILTIN_ADAPTER_BOOTSTRAP: readonly BuiltinAdapterBootstrap[] = [
  {
    "packageName": "ai-jue-adapter-claude",
    "discovery": [
      ".claude",
      "CLAUDE.md"
    ],
    "skillRoots": [
      {
        "project": ".claude/skills",
        "user": ".claude/skills"
      }
    ]
  },
  {
    "packageName": "ai-jue-adapter-codex",
    "discovery": [
      "AGENTS.md",
      ".agents/skills",
      ".codex"
    ],
    "skillRoots": [
      {
        "project": ".agents/skills",
        "user": ".agents/skills"
      }
    ]
  },
  {
    "packageName": "ai-jue-adapter-hermes",
    "discovery": [
      "MEMORY.md"
    ],
    "skillRoots": [
      {
        "project": "skills",
        "user": ".hermes/skills",
        "categorized": true
      }
    ]
  },
  {
    "packageName": "ai-jue-adapter-openclaw",
    "discovery": [
      "openclaw.json"
    ],
    "skillRoots": [
      {
        "project": "skills",
        "user": ".openclaw/workspace/skills"
      }
    ]
  },
  {
    "packageName": "ai-jue-adapter-antigravity",
    "discovery": [
      ".agents",
      "AGENTS.md",
      "plugin.json",
      ".antigravity-plugin"
    ],
    "skillRoots": [
      {
        "project": ".agents/skills",
        "user": ".gemini/config/skills"
      }
    ]
  },
  {
    "packageName": "ai-jue-adapter-workbuddy",
    "discovery": [
      ".codebuddy",
      ".workbuddy"
    ],
    "skillRoots": [
      {
        "project": ".workbuddy/skills",
        "user": ".workbuddy/skills"
      }
    ]
  }
];
