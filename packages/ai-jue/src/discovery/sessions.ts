import fs from "node:fs";
import path from "node:path";
import { resolvePathWithinRoot } from "ai-jue-core";

type Scope = "project" | "user";
type Client = "codex" | "claude";

// Only these public labels cross the CLI boundary. Never print free text from a transcript.
const topics = {
  "code-review": /代码审查|审查代码|审查变更|代码评审|审查.{0,24}差异|code review|review (?:the |this )?(?:diff|code|pr|changes)/i,
  "test-regression": /回归测试|跑测试|验证回归|补充测试|集成测试|(?:run|regression|integration|unit) tests?/i,
  "release-check": /发布前|发布检查|发版|发布流程|release (?:process|check|verification)|verify (?:the )?release/i,
  "docs-sync": /同步文档|文档.{0,10}同步|更新文档|(?:update|sync) (?:the )?(?:docs|documentation)/i,
  "debug-failure": /排查|定位故障|复现问题|修复.{0,10}(?:错误|故障)|debug|reproduce (?:the )?(?:bug|issue)/i,
  "asset-sync": /同步.{0,8}(?:技能|资产)|(?:技能|资产).{0,8}同步|sync (?:my )?(?:skills|assets)/i,
};
const maxFiles = 64;
const prefixBytes = 64 * 1024;

type Entry = Record<string, unknown>;
function record(value: unknown): Entry {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Entry : {};
}

function message(row: Entry, client: Client): unknown {
  const part = client === "codex" ? record(row.payload) : record(row.message);
  if (client === "codex") {
    if (row.type === "event_msg" && part.type === "user_message") return part.message;
    if (row.type !== "response_item" || part.role !== "user") return;
  } else if (row.type !== "user" || part.role !== "user" || row.isMeta || row.isSidechain) return;
  if (typeof part.content === "string") return part.content;
  const type = client === "codex" ? "input_text" : "text";
  return Array.isArray(part.content) ? record(part.content.find(value => record(value).type === type)).text : undefined;
}

/** Worktree boundaries matter even when two projects have the same basename. */
function owner(cwd: unknown, project: string, home: string): Scope | undefined {
  if (typeof cwd !== "string" || !path.isAbsolute(cwd) || cwd.length > 4096) return;
  const current = path.resolve(cwd);
  if (path.relative(home, current) === "") return "user";
  const relative = path.relative(project, current);
  if (project === home || path.isAbsolute(relative) || relative.split(path.sep)[0] === "..") return;
  if (relative) {
    let dir = project;
    for (const part of relative.split(path.sep)) {
      dir = path.join(dir, part);
      if (fs.lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink() || fs.existsSync(path.join(dir, ".git"))) return;
    }
  }
  return "project";
}

/**
 * Read bounded prefixes in known history layouts only. Count each topic once per
 * session, even when a client records a user turn in two different event formats.
 */
export function sessionEvidence(project: string, home: string) {
  const counts = { project: 0, user: 0 };
  const hits = { project: new Map<string, number>(), user: new Map<string, number>() };
  let partial = false, scanned = 0, skipped = 0, bytesRead = 0;
  const seen = new Set<string>();
  const buffer = Buffer.alloc(prefixBytes);
  function scan(client: Client, start: string, depth: number) {
    let remaining = maxFiles, directories = 128;
    function visit(relative: string, depth: number): void {
      if (!remaining || !directories) { partial = true; return; }
      directories--;
      const dir = resolvePathWithinRoot(home, relative, { rejectSymlinks: true });
      if (!fs.existsSync(dir)) return;
      const entries: fs.Dirent[] = [];
      let inspected = 0;
      const handle = fs.opendirSync(dir);
      try {
        for (let entry; (entry = handle.readSync());) {
          if (++inspected > 1024) { partial = true; break; }
          if (entry.isSymbolicLink()) { skipped++; continue; }
          if (entry.isFile() && entry.name.endsWith(".jsonl") ||
              entry.isDirectory() && depth && (client === "claude" || /^\d{2,4}$/.test(entry.name))) {
            entries.push(entry);
          }
        }
      } finally {
        handle.closeSync();
      }
      const bucket = (p: string) => p.replace(/[^a-z0-9]/gi, "-");
      const primary = bucket(project), personal = bucket(home);
      const rank = (name: string) => name === primary ? 2 : name === personal ? 1 : 0;
      entries.sort((a, b) => rank(b.name) - rank(a.name) || b.name.localeCompare(a.name));
      for (const entry of entries) {
        if (!remaining) { partial = true; break; }
        const name = relative + "/" + entry.name;
        try {
          if (entry.isDirectory()) { visit(name, depth - 1); continue; }
          remaining--;
          const file = resolvePathWithinRoot(home, name, { rejectSymlinks: true });
          const fd = fs.openSync(file, "r");
          let length: number;
          try {
            const stat = fs.fstatSync(fd);
            if (!stat.isFile() || stat.nlink > 1) { skipped++; continue; }
            length = fs.readSync(fd, buffer, 0, prefixBytes, 0);
            if (stat.size > length) partial = true;
          } finally {
            fs.closeSync(fd);
          }
          scanned++;
          bytesRead += length;
          const matched = new Set<string>();
          let scope: Scope | undefined;
          let id: string | undefined;
          let hasRequest = false;
          for (const line of buffer.toString("utf8", 0, length).split("\n")) {
            if (!line.trim()) continue;
            let row: Entry;
            try { row = record(JSON.parse(line)); }
            catch { partial = true; continue; }
            const meta = client === "codex" && row.type === "session_meta" ? record(row.payload) : {};
            if (record(meta.source).subagent || row.isSidechain) { scope = undefined; break; }
            const key = client === "codex" ? meta.id : row.sessionId;
            if (typeof key === "string" && key) id = client + "/" + key;
            const cwd = client === "codex" ? meta.cwd : row.cwd;
            if (cwd !== undefined) {
              const next = owner(cwd, project, home);
              if (!next || (scope && scope !== next)) { scope = undefined; break; }
              scope = next;
            }
            if (!scope) continue;
            const text = message(row, client);
            if (typeof text !== "string" || !text.trim() || /^\s*(?:<|# AGENTS\.md|# Instructions)/i.test(text)) continue;
            hasRequest = true;
            for (const [topic, pattern] of Object.entries(topics)) {
              if (pattern.test(text)) matched.add(topic);
            }
          }
          if (!scope || !hasRequest || (id && seen.has(id))) { skipped++; continue; }
          if (id) seen.add(id);
          counts[scope]++;
          for (const topic of matched) hits[scope].set(topic, (hits[scope].get(topic) ?? 0) + 1);
        } catch { skipped++; partial = true; }
      }
    }
    try { visit(start, depth); }
    catch { skipped++; partial = true; }
  }
  scan("codex", ".codex/sessions", 3);
  scan("claude", ".claude/projects", 1);
  const scope = counts.project ? "project" : counts.user ? "user" : undefined;
  const candidates = scope ? [...hits[scope]].filter(([, count]) => count >= 2)
    .sort(([a, n], [b, m]) => m - n || a.localeCompare(b))
    .map(([topic, sessions]) => ({ topic, sessions })) : [];
  return { scope, matched: scope ? counts[scope] : 0, scanned, skipped, bytesRead, partial, candidates };
}
