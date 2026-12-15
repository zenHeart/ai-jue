---
layout: home

title: Jue — Define once, adapt everywhere
titleTemplate: false
---

<HomeHero locale="en" />

<div class="jue-home">

<section class="home-section split-section">
  <div>
    <p class="eyebrow">Find existing assets</p>
    <h2>Take your Claude Code skill to Codex.</h2>
    <p class="section-lead">Find the skills, rules and references you rely on. Install the two adapters and preview the files Codex will receive before writing.</p>
    <a class="text-link" href="/en/guide/discover-assets">Look in project and user directories →</a>
  </div>
  <div class="code-window">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre role="region" aria-label="Find existing assets" tabindex="0"><code>npx jue apply --from claude --adapter codex --dry-run
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check</code></pre>
  </div>
</section>

<section class="home-section split-section">
  <div>
    <p class="eyebrow">One source for several Agents</p>
    <h2>Share the team checklist. Keep project details local.</h2>
    <p class="section-lead">Capture skills in .ai/. Install a published preset from npm and a team preset from disk. Both use the same schema. Override the skill instructions in your project and keep the shared attachment.</p>
    <a class="text-link" href="/en/guide/presets">See how overlapping skills merge →</a>
  </div>
  <div class="code-window">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre role="region" aria-label="One source for several Agents" tabindex="0"><code>npm install -D jue-preset-base ../team
// ai.config.js
module.exports = {
  presets: ["base", "team"]
}</code></pre>
  </div>
</section>

<section class="home-section quickstart">
  <div>
    <p class="eyebrow">Reuse your assets</p>
    <h2>Where should the next edit go?</h2>
  </div>
  <ol>
    <li><span>01</span><div><strong>Keep it in the project</strong><code>.ai/skills/review/</code><a class="text-link" href="/en/guide/migration">Capture project assets →</a></div></li>
    <li><span>02</span><div><strong>Use it across projects</strong><code>--scope user</code><a class="text-link" href="/en/guide/user-scope-and-reuse">Choose user or project scope →</a></div></li>
    <li><span>03</span><div><strong>Use a second device</strong><code>jue apply --sync</code><a class="text-link" href="/en/guide/cross-device-sync">Sync personal skills and references →</a></div></li>
  </ol>
</section>

<section class="home-section">
  <p class="eyebrow">Verify the result</p>
  <h2>Can a new session find the skill and read its files?</h2>
  <a class="text-link" href="/en/guide/agent-quickstarts">Check discovery by Agent →</a>
  <div class="adapter-grid">
    <article><span class="adapter-mark brand"><img src="/brands/claude.svg" alt="Claude" /></span><h3>Claude</h3><p>Skills, Agents, Rules, Hooks, and MCP</p></article>
    <article><span class="adapter-mark brand"><img src="/brands/openai.svg" alt="Codex" /></span><h3>Codex</h3><p>AGENTS.md, Skills, Agents, Hooks, and MCP</p></article>
    <article><span class="adapter-mark">G</span><h3>Grok Build</h3><p>Project skills through the Cursor-compatible layout</p></article>
    <article><span class="adapter-mark">O</span><h3>OpenClaw</h3><p>AGENTS.md, Skills, Hooks, and MCP (workspace / compatible-bundle)</p></article>
    <article><span class="adapter-mark">H</span><h3>Hermes</h3><p>MEMORY.md, Skills, and MCP (workspace / skill-plugin)</p></article>
    <article><span class="adapter-mark">A</span><h3>Antigravity / Agy</h3><p>.agents, Rules, Skills, Hooks, and MCP (project / Plugin)</p></article>
  </div>
</section>

</div>
