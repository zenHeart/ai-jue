import fs from "node:fs";
import path from "node:path";
import { resolvePathWithinRoot } from "ai-jue-core";
import { BUILTIN_ADAPTER_BOOTSTRAP } from "../builtin-adapter-bootstrap";
import { sessionEvidence } from "./sessions";

// Shared filenames alone cannot identify the running client.
const shared = new Set(["AGENTS.md", ".agents", ".agents/skills", "MEMORY.md", "plugin.json"]);

function detect(root: string) {
  return BUILTIN_ADAPTER_BOOTSTRAP.flatMap(({ packageName, discovery }) => {
    const id = packageName.slice("ai-jue-adapter-".length);
    const markers = id === "claude" ? [...discovery, ".claude.json"] : discovery;
    return markers.some(marker => !shared.has(marker) && fs.existsSync(path.join(root, marker))) ? [id] : [];
  });
}

/** Explicit caller identity wins. An installed client in HOME is only a suggestion. */
export function activeAgent(project: string[], env: NodeJS.ProcessEnv, explicit?: string) {
  if (explicit) {
    if (!BUILTIN_ADAPTER_BOOTSTRAP.some(entry => entry.packageName === "ai-jue-adapter-" + explicit))
      throw new Error("Unknown built-in Agent.");
    return explicit;
  }
  const codex = Boolean(env.CODEX_THREAD_ID || env.CODEX_CI === "1");
  const claude = env.CLAUDECODE === "1";
  if (codex || claude) return codex === claude ? undefined : codex ? "codex" : "claude";
  return project.length === 1 ? project[0] : undefined;
}

/** Inventory names without evaluating project configuration, loading Adapters or opening skill bodies. */
export function discoverAssets(cwd: string, home: string, env: NodeJS.ProcessEnv, adapter?: string, sessions = false) {
  const atHome = path.relative(home, cwd) === "";
  const project = atHome ? [] : detect(cwd);
  const user = detect(home);
  const active = activeAgent(project, env, adapter);
  const compatibility = [...new Set([...project, ...user])].filter(id => id !== active);
  const names = new Map<string, string[]>();
  let partial = false;
  function list(root: string, relative: string, label: string) {
    try {
      const dir = resolvePathWithinRoot(root, relative, { rejectSymlinks: true });
      if (!fs.existsSync(dir)) return;
      const handle = fs.opendirSync(dir);
      try {
        let remaining = 1024;
        for (let entry; (entry = handle.readSync());) {
          if (!remaining--) { partial = true; break; }
          if (entry.isSymbolicLink()) { partial = true; continue; }
          if (!entry.isDirectory() || !/^[a-z0-9][a-z0-9_.-]*$/i.test(entry.name)) continue;
          if (!fs.lstatSync(path.join(dir, entry.name, "SKILL.md"), { throwIfNoEntry: false })?.isFile()) continue;
          names.set(entry.name, [...(names.get(entry.name) ?? []), label + relative]);
        }
      } finally { handle.closeSync(); }
    } catch { partial = true; }
  }
  for (const dir of [".ai/skills", ".agents/skills", ".claude/skills"]) {
    if (!atHome) list(cwd, dir, "");
    list(home, dir === ".ai/skills" ? ".ai-jue/" + dir : dir, "~/");
  }
  const skills = [...names].sort(([a], [b]) => a.localeCompare(b))
    .map(([name, locations]) => ({ name, locations, sameName: locations.length > 1 }));
  const evidence = sessions ? sessionEvidence(cwd, home) : undefined;
  const scope = evidence?.scope ?? (atHome ? "user" : "project");
  return {
    active, project, user, compatibility, skills, partial,
    destination: scope === "user" ? "~/.ai-jue/.ai/skills/" : ".ai/skills/",
    sessions: evidence,
  };
}
