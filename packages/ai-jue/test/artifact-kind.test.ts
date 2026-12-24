import { describe, expect, it } from "vitest";
import claudeExtension from "ai-jue-adapter-claude";
import codexExtension from "ai-jue-adapter-codex";
import hermesExtension from "ai-jue-adapter-hermes";
import openclawExtension from "ai-jue-adapter-openclaw";
import {
  resolveArtifactKind,
  resolvePluginManifest,
  resolveBundlePluginManifest,
  resolveApplyPluginManifest,
  isTargetEnabled,
  resolveTargetSelection,
  adapterConfigKey,
  UnsupportedArtifactKindError,
} from "../src/artifact-kind";

const claudeMetadata = claudeExtension.adapters[0].metadata!;
const codexMetadata = codexExtension.adapters[0].metadata!;
const openclawMetadata = openclawExtension.adapters[0].metadata!;
const hermesMetadata = hermesExtension.adapters[0].metadata!;

describe("Adapter target identity", () => {
  it("does not synthesize config keys from a conventional package prefix", () => {
    expect(adapterConfigKey("ai-jue-adapter-neutral")).toBe("ai-jue-adapter-neutral");
    expect(resolveTargetSelection({ targets: { neutral: { enabled: false } } },
      "ai-jue-adapter-neutral")).toBeUndefined();
    expect(resolveTargetSelection({ targets: { "ai-jue-adapter-neutral": { enabled: false } } },
      "ai-jue-adapter-neutral")).toEqual({ enabled: false });
  });

  it("uses only declared aliases and exact identity for metadata-backed targets", () => {
    const metadata = { configKey: "vendor", aliases: ["explicit"] } as const;
    const config = { targets: { neutral: { enabled: false },
      "ai-jue-adapter-neutral": { enabled: true } } };
    expect(resolveTargetSelection(config, "ai-jue-adapter-neutral", metadata)).toEqual({ enabled: true });
    expect(resolveTargetSelection({ targets: { explicit: { enabled: false } } },
      "ai-jue-adapter-neutral", metadata)).toEqual({ enabled: false });
  });
});

describe("resolveArtifactKind", () => {
  it("resolves custom Artifact aliases from Adapter metadata", () => {
    const metadata = {
      configKey: "neutral",
      defaultArtifact: "workspace",
      artifacts: [
        { id: "workspace", aliases: ["project", "auto"] },
        { id: "bundle", aliases: ["plugin"] },
      ],
    } as const;
    expect(resolveArtifactKind({ adapterName: "vendor-neutral", metadata })).toBe("workspace");
    expect(resolveArtifactKind({ adapterName: "vendor-neutral", metadata, cliArtifact: "plugin" })).toBe("bundle");
    expect(resolveArtifactKind({
      adapterName: "vendor-neutral",
      metadata,
      config: { targets: { neutral: { artifact: "plugin" } } },
    })).toBe("bundle");
  });

  it("uses Adapter metadata defaults and aliases", () => {
    expect(resolveArtifactKind({ adapterName: "ai-jue-adapter-claude", metadata: claudeMetadata })).toBe("project");
    expect(resolveArtifactKind({ adapterName: "codex", metadata: codexMetadata })).toBe("project");
    expect(resolveArtifactKind({ adapterName: "openclaw", metadata: openclawMetadata })).toBe("workspace");
    expect(resolveArtifactKind({ adapterName: "hermes", metadata: hermesMetadata })).toBe("workspace");
  });

  it("lets CLI --artifact plugin mean installable pack with low cognitive load", () => {
    expect(resolveArtifactKind({ adapterName: "claude-code", metadata: claudeMetadata, cliArtifact: "plugin" })).toBe("plugin");
    expect(resolveArtifactKind({ adapterName: "codex", metadata: codexMetadata, cliArtifact: "plugin" })).toBe("plugin");
    expect(resolveArtifactKind({ adapterName: "openclaw", metadata: openclawMetadata, cliArtifact: "plugin" })).toBe("compatible-bundle");
  });

  it("honors targets.<adapter>.artifact when CLI is omitted", () => {
    expect(resolveArtifactKind({
      adapterName: "ai-jue-adapter-claude",
      metadata: claudeMetadata,
      config: { targets: { "claude-code": { artifact: "plugin" } } },
    })).toBe("plugin");
    expect(resolveArtifactKind({
      adapterName: "openclaw",
      metadata: openclawMetadata,
      config: { targets: { openclaw: { artifact: "compatible-bundle" } } },
    })).toBe("compatible-bundle");
  });

  it("lets CLI override targets", () => {
    expect(resolveArtifactKind({
      adapterName: "codex",
      metadata: codexMetadata,
      cliArtifact: "project",
      config: { targets: { codex: { artifact: "plugin" } } },
    })).toBe("project");
  });

  it('keeps "auto" on the stable Adapter default instead of accepting module-level detection', () => {
    expect(resolveArtifactKind({
      adapterName: "codex",
      metadata: codexMetadata,
      cliArtifact: "auto",
      existingArtifactKind: "plugin",
    } as any)).toBe("project");
    expect(resolveArtifactKind({
      adapterName: "openclaw",
      metadata: openclawMetadata,
      config: { targets: { openclaw: { artifact: "auto" } } },
      existingArtifactKind: "compatible-bundle",
    } as any)).toBe("workspace");
  });

  it("maps Hermes plugin to skill-plugin", () => {
    expect(resolveArtifactKind({ adapterName: "hermes", metadata: hermesMetadata, cliArtifact: "plugin" })).toBe("skill-plugin");
    expect(resolveArtifactKind({ adapterName: "hermes", metadata: hermesMetadata, cliArtifact: "skill-plugin" })).toBe("skill-plugin");
    expect(() => resolveArtifactKind({
      adapterName: "hermes",
      metadata: hermesMetadata,
      cliArtifact: "compatible-bundle",
    })).toThrow(UnsupportedArtifactKindError);
  });

  it("keeps only a generic project fallback for legacy Adapters without metadata", () => {
    expect(resolveArtifactKind({ adapterName: "unknown-adapter" })).toBe("project");
    expect(() => resolveArtifactKind({
      adapterName: "unknown-adapter",
      cliArtifact: "plugin",
    })).toThrow(UnsupportedArtifactKindError);
    expect(resolveArtifactKind({ adapterName: "openclaw" })).toBe("project");
  });
});

describe("target selection", () => {
  it("preserves enabled=false for --all filtering without entering Canonical", () => {
    const config = {
      targets: {
        "claude-code": { enabled: false, scope: "project" as const },
        codex: { enabled: true },
      },
    };
    expect(isTargetEnabled(config, "ai-jue-adapter-claude", claudeMetadata)).toBe(false);
    expect(isTargetEnabled(config, "ai-jue-adapter-codex")).toBe(true);
    expect(resolveTargetSelection(config, "ai-jue-adapter-claude", claudeMetadata)).toEqual({
      enabled: false,
      scope: "project",
    });
  });
});

describe("resolvePluginManifest", () => {
  it("prefers tools.<adapter>.pluginManifest", () => {
    expect(
      resolvePluginManifest(
        {
          presets: ["ai-assets"],
          tools: { claude: { pluginManifest: { name: "my-pack", version: "2.0.0" } } },
        },
        "claude",
      ),
    ).toEqual({
      name: "my-pack",
      version: "2.0.0",
      description: undefined,
      author: { name: "ai-jue" },
    });
  });

  it("honors an explicit tools.<adapter>.pluginManifest.author", () => {
    expect(
      resolvePluginManifest(
        {
          presets: ["ai-assets"],
          tools: {
            claude: {
              pluginManifest: { name: "my-pack", version: "2.0.0", author: { name: "Jane Doe" } },
            },
          },
        },
        "claude",
      ),
    ).toEqual({
      name: "my-pack",
      version: "2.0.0",
      description: undefined,
      author: { name: "Jane Doe" },
    });
  });

  it("falls back to preset name", () => {
    expect(resolvePluginManifest({ presets: ["jue-preset-ai-assets"] }, "codex")).toEqual({
      name: "ai-assets",
      version: "0.1.0",
      description: "Generated by ai-jue from preset jue-preset-ai-assets",
      author: { name: "ai-jue" },
    });
  });

  it("always provides a Codex Plugin identity even without a Preset name", () => {
    expect(resolvePluginManifest({}, "codex")).toEqual({
      name: "jue-plugin",
      version: "0.1.0",
      description: "Generated by ai-jue",
      author: { name: "ai-jue" },
    });
  });

  it("always includes an author so claude plugin validate --strict does not warn", () => {
    // RFC-0002's native confirmation path (`claude plugin validate --strict`)
    // treats a missing author as a failure, not just a warning.
    const manifest = resolvePluginManifest({ presets: ["jue-preset-ai-assets"] }, "claude");
    expect(manifest?.author?.name).toBeTruthy();
  });
});

describe("resolveBundlePluginManifest", () => {
  it("resolves one global identity so delegate writers never diverge", () => {
    // Claude, Codex and OpenClaw(compatible-bundle) all emit the same
    // `.claude-plugin/plugin.json` / `.codex-plugin/plugin.json` pair in one
    // project root; the identity must therefore be a single deterministic
    // value regardless of which Adapter asks. Claude's key wins, then
    // Codex's, then the requesting Adapter's own — so every Adapter in the
    // run writes the same manifest and re-runs are idempotent (RFC-0002
    // acceptance criterion 6).
    const config = {
      tools: {
        claude: { pluginManifest: { name: "cc-pack", version: "1.0.0" } },
        codex: { pluginManifest: { name: "cx-pack", version: "1.0.0" } },
        openclaw: { pluginManifest: { name: "oc-pack", version: "1.0.0" } },
      },
    };
    expect(resolveBundlePluginManifest(config, "openclaw")?.name).toBe("cc-pack");
    expect(resolveBundlePluginManifest(config, "codex")?.name).toBe("cc-pack");
  });

  it("honors the Codex key when Claude has none", () => {
    const config = {
      tools: {
        codex: { pluginManifest: { name: "cx-pack", version: "1.0.0" } },
        openclaw: { pluginManifest: { name: "oc-pack", version: "1.0.0" } },
      },
    };
    expect(resolveBundlePluginManifest(config, "openclaw")?.name).toBe("cx-pack");
    expect(resolveBundlePluginManifest(config, "codex")?.name).toBe("cx-pack");
  });

  it("falls back to preset-derived identity when no tool key is configured", () => {
    expect(resolveBundlePluginManifest({ presets: ["jue-preset-team"] }, "openclaw")?.name).toBe(
      "team",
    );
  });

  it("always resolves an identity for empty config via the Codex fallback", () => {
    // resolvePluginManifest has no claude/codex branch default for empty
    // config, but the Codex key always provides jue-plugin — so a bundle
    // with no identity configuration is still deterministic.
    expect(resolveBundlePluginManifest({}, "claude")?.name).toBe("jue-plugin");
    expect(resolveBundlePluginManifest({}, "openclaw")?.name).toBe("jue-plugin");
  });
});

describe("resolveApplyPluginManifest", () => {
  it.each([
    ["codex", "plugin"],
    ["openclaw", "compatible-bundle"],
    ["hermes", "skill-plugin"],
  ])("honors the explicit %s manifest before preset defaults", (key, kind) => {
    const pluginManifest = { name: "team-pack", version: "4.5.6", description: "Shared checklist" };
    const tools = { [key]: { pluginManifest } };
    for (const presets of [[], ["team"]]) {
      expect(resolveApplyPluginManifest({ tools, presets }, key, kind)).toMatchObject(pluginManifest);
    }
  });

  it("keeps the Hermes skill pack independent of the shared bundle", () => {
    const config = { presets: ["team"], tools: {
      claude: { pluginManifest: { name: "shared" } },
      hermes: { pluginManifest: { name: "personal", version: "1.2.0" } },
    } };
    expect(resolveApplyPluginManifest(config, "hermes", "skill-plugin")).toMatchObject({
      name: "personal", version: "1.2.0",
    });
    expect(resolveApplyPluginManifest(config, "codex", "plugin")?.name).toBe("shared");
  });

  it("uses the Agy plugin identity even when another adapter has a manifest", () => {
    const config = { tools: {
      claude: { pluginManifest: { name: "claude-only" } },
      antigravity: { pluginManifest: { name: "agy-check", version: "0.3.0" } },
    } };
    expect(resolveApplyPluginManifest(config, "antigravity", "plugin")).toMatchObject({
      name: "agy-check", version: "0.3.0",
    });
    expect(resolveApplyPluginManifest({}, "antigravity", "plugin")?.name).toBe("jue-plugin");
  });

  const mixed = {
    tools: {
      claude: { pluginManifest: { name: "cc-pack", version: "1.0.0" } },
      openclaw: { pluginManifest: { name: "oc-pack", version: "1.0.0" } },
    },
  };

  it("does not leak private variables into Claude or auto OpenClaw bundles", () => {
    expect(resolveApplyPluginManifest(mixed, "claude", "plugin")?.variables).toBeUndefined();
    expect(
      resolveApplyPluginManifest(mixed, "openclaw", "compatible-bundle")?.variables,
    ).toBeUndefined();
    expect(resolveApplyPluginManifest(mixed, "openclaw", "compatible-bundle")?.name).toBe("cc-pack");
  });

});
