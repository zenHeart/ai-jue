import fs from "node:fs";
import path from "node:path";
import { resolvePathWithinRoot } from "ai-jue-core";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../builtin-adapter-bootstrap";
import { sessionEvidence } from "./sessions";

// Shared filenames alone cannot identify the running client.
const shared = new Set(["AGENTS.md", ".agents", ".agents/skills", "MEMORY.md", "plugin.json"]);

export function hasNativeMarker(root: string, markers: readonly string[]): boolean {
  return markers.some(marker => !shared.has(marker) && fs.existsSync(path.join(root, marker)));
}

const agentName = (packageName: string) => packageName.slice("ai-jue-adapter-".length);

export function detectAgents(root: string) {
  const agents = BUILTIN_ADAPTER_BOOTSTRAP.flatMap(({ packageName, discovery }) => {
    const id = agentName(packageName);
    const markers = id === "claude" ? [...discovery, ".claude.json"] : discovery;
    return hasNativeMarker(root, markers) ? [id] : [];
  });
  if (fs.existsSync(path.join(root, ".grok"))) agents.push("grok");
  return agents;
}

/** Explicit caller identity wins. An installed client in HOME is only a suggestion. */
export function activeAgent(project: string[], env: NodeJS.ProcessEnv, explicit?: string) {
  if (explicit) {
    if (typeof explicit !== "string") throw new Error("Select one Agent with --adapter.");
    const token = explicit.trim().toLowerCase();
    if (token === "grok") return token;
    const matches = BUILTIN_ADAPTER_BOOTSTRAP.filter(({ packageName, aliases }) =>
      agentName(packageName) === token || aliases.some(alias => alias.toLowerCase() === token),
    );
    if (!matches.length) throw new Error("Unknown built-in Agent.");
    if (matches.length > 1) throw new Error("Ambiguous built-in Agent.");
    return agentName(matches[0].packageName);
  }
  const codex = Boolean(env.CODEX_THREAD_ID || env.CODEX_CI === "1");
  const claude = env.CLAUDECODE === "1";
  if (codex || claude) return codex === claude ? undefined : codex ? "codex" : "claude";
  return project.length === 1 ? project[0] : undefined;
}

/** Inventory names without evaluating project configuration, loading Adapters or opening skill bodies. */
export function discoverAssets(cwd: string, home: string, env: NodeJS.ProcessEnv, adapter?: string, sessions = false) {
  const atHome = path.relative(home, cwd) === "";
  const project = atHome ? [] : detectAgents(cwd);
  const user = detectAgents(home);
  const active = activeAgent(project, env, adapter);
  const compatibility = [...new Set([...project, ...user])].filter(id => id !== active);
  const names = new Map<string, string[]>();
  let partial = false;
  function inventory(root: string, scope: "project" | "user") {
    // Codex and Antigravity can share a physical root. A categorized layout
    // may also coexist with a flat layout, so enumerate each directory once.
    const roots = new Map<string, Set<"flat" | "category">>();
    for (const { skillRoots } of BUILTIN_ADAPTER_BOOTSTRAP) {
      for (const layout of skillRoots) {
        const dir = layout[scope];
        if (!dir) continue;
        const modes = roots.get(dir) ?? new Set();
        modes.add(layout.categorized ? "category" : "flat");
        roots.set(dir, modes);
      }
    }
    roots.set(".grok/skills", new Set(["flat"]));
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
