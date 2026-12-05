/**
 * Generated compatibility snapshot for footprint-based auto-install of missing
 * official Adapters. Runtime discovery uses Adapter metadata; this snapshot is
 * only read before a package exists. Keep it in sync with the built-in
 * Extension exports via adapter-discovery.test.ts.
 */
export interface BuiltinAdapterBootstrap {
  packageName: string;
  discovery: readonly string[];
}

export const BUILTIN_ADAPTER_BOOTSTRAP: readonly BuiltinAdapterBootstrap[] = [
  {
    "packageName": "ai-jue-adapter-claude",
    "discovery": [
      ".claude",
      "CLAUDE.md"
    ]
  },
  {
    "packageName": "ai-jue-adapter-codex",
    "discovery": [
      "AGENTS.md",
      ".agents/skills",
      ".codex"
    ]
  },
  {
    "packageName": "ai-jue-adapter-cursor",
    "discovery": [
      ".cursor"
    ]
  },
  {
    "packageName": "ai-jue-adapter-hermes",
    "discovery": [
      "MEMORY.md"
    ]
  },
  {
    "packageName": "ai-jue-adapter-openclaw",
    "discovery": [
      "openclaw.json"
    ]
  },
  {
    "packageName": "ai-jue-adapter-antigravity",
    "discovery": [
      ".agents",
      "AGENTS.md",
      "plugin.json",
      ".antigravity-plugin"
    ]
  }
];
