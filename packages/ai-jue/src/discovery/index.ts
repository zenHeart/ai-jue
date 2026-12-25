import fs from "node:fs";
import path from "node:path";
import { resolvePathWithinRoot } from "ai-jue-core";
import { BUILTIN_ADAPTER_BOOTSTRAP, type BuiltinAdapterBootstrap } from "../builtin-adapter-bootstrap";
import { sessionEvidence } from "./sessions";

// Shared filenames alone cannot identify the running client.
const shared = new Set(["AGENTS.md", ".agents", ".agents/skills", "MEMORY.md", "plugin.json"]);

export function hasNativeMarker(root: string, markers: readonly string[]): boolean {
  return markers.some(marker => !shared.has(marker) && fs.existsSync(path.join(root, marker)));
}

// Inventory metadata is intentionally non-executable. A read-only profile does
// not grant permission to resolve, import or install an Adapter.
type InventoryProfile = Pick<BuiltinAdapterBootstrap,
  "inventoryId" | "aliases" | "inventoryDiscovery" | "skillRoots">;

const DEFAULT_INVENTORY_PROFILES: readonly InventoryProfile[] = [
  ...BUILTIN_ADAPTER_BOOTSTRAP,
  { inventoryId: "grok", aliases: [], inventoryDiscovery: [".grok"],
    skillRoots: [{ project: ".grok/skills", user: ".grok/skills" }] },
];

export function detectAgents(root: string, profiles: readonly InventoryProfile[] = DEFAULT_INVENTORY_PROFILES) {
  return profiles.flatMap(({ inventoryId: id, inventoryDiscovery }) =>
    hasNativeMarker(root, inventoryDiscovery) ? [id] : [],
  );
}

/** Explicit caller identity wins. An installed client in HOME is only a suggestion. */
export function activeAgent(project: string[], env: NodeJS.ProcessEnv, explicit?: string, profiles: readonly InventoryProfile[] = DEFAULT_INVENTORY_PROFILES) {
  if (explicit) {
    if (typeof explicit !== "string") throw new Error("Select one Agent with --adapter.");
    const token = explicit.trim().toLowerCase();
    const matches = profiles.filter(({ inventoryId, aliases }) =>
      inventoryId.toLowerCase() === token || aliases.some(alias => alias.toLowerCase() === token),
    );
    if (!matches.length) throw new Error("Unknown built-in Agent.");
    if (matches.length > 1) throw new Error("Ambiguous built-in Agent.");
    return matches[0].inventoryId;
  }
  const codex = profiles.some(profile => profile.inventoryId === "codex") && Boolean(env.CODEX_THREAD_ID || env.CODEX_CI === "1");
  const claude = profiles.some(profile => profile.inventoryId === "claude") && env.CLAUDECODE === "1";
  if (codex || claude) return codex === claude ? undefined : codex ? "codex" : "claude";
  return project.length === 1 ? project[0] : undefined;
}

/** Inventory names without evaluating project configuration, loading Adapters or opening skill bodies. */
export function discoverAssets(cwd: string, home: string, env: NodeJS.ProcessEnv, adapter?: string, sessions = false, profiles: readonly InventoryProfile[] = DEFAULT_INVENTORY_PROFILES) {
  const atHome = path.relative(home, cwd) === "";
  const project = atHome ? [] : detectAgents(cwd, profiles);
  const user = detectAgents(home, profiles);
  const active = activeAgent(project, env, adapter, profiles);
  const compatibility = [...new Set([...project, ...user])].filter(id => id !== active);
  const names = new Map<string, string[]>();
  let partial = false;
  function inventory(root: string, scope: "project" | "user") {
    // Codex and Antigravity can share a physical root. A categorized layout
    // may also coexist with a flat layout, so enumerate each directory once.
    const roots = new Map<string, Set<"flat" | "category">>();
    for (const { skillRoots } of profiles) {
      for (const layout of skillRoots) {
        const dir = layout[scope];
        if (!dir) continue;
        const modes = roots.get(dir) ?? new Set();
        modes.add(layout.categorized ? "category" : "flat");
        roots.set(dir, modes);
      }
    }
    for (const [dir, modes] of roots) {
      let remaining = 1024;
      function list(relative: string, flat: boolean, categorized: boolean) {
        const absolute = resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
        if (!fs.existsSync(absolute)) return;
        const handle = fs.opendirSync(absolute);
        try {
          for (let entry; (entry = handle.readSync());) {
            if (remaining-- <= 0) { partial = true; break; }
            if (entry.isSymbolicLink()) { partial = true; continue; }
            if (!entry.isDirectory() || !/^[a-z0-9][a-z0-9_.-]*$/i.test(entry.name)) continue;
            const main = path.join(absolute, entry.name, "SKILL.md");
            const stat = fs.lstatSync(main, { throwIfNoEntry: false });
            if (stat?.isSymbolicLink()) { partial = true; continue; }
            if (flat && stat?.isFile()) {
              const location = (scope === "user" ? "~/" : "") + relative;
              names.set(entry.name, [...(names.get(entry.name) ?? []), location]);
            } else if (categorized && !stat) {
              list(relative + "/" + entry.name, true, false);
            }
          }
        } finally { handle.closeSync(); }
      }
      try { list(dir, modes.has("flat"), modes.has("category")); }
      catch { partial = true; }
    }
  }
  if (!atHome) inventory(cwd, "project");
  inventory(home, "user");
  const skills = [...names].sort(([a], [b]) => a.localeCompare(b))
    .map(([name, locations]) => ({ name, locations, sameName: locations.length > 1 }));
  const evidence = sessions ? sessionEvidence(cwd, home) : undefined;
  const scope = evidence?.scope ?? (atHome ? "user" : "project");
  return {
    active, project, user, compatibility, skills, partial,
    destination: scope === "user" ? "~/.agents/skills/" : ".agents/skills/",
    sessions: evidence,
  };
}
