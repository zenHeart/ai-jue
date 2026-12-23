---
layout: home

title: Jue — Define once, adapt everywhere
titleTemplate: false
---

<HomeHero locale="en" />

<div class="jue-home">

<section class="home-section setup vp-doc" id="install" tabindex="-1">
  <p class="eyebrow">First time here?</p>
  <h2>Paste the prompt in Codex, Claude Code or Grok Build</h2>
  <p class="section-lead">Even an empty folder works. Your Agent checks the environment, installs Jue's base preset, and suggests one capability asset to reuse.</p>

```text
<!-- @include: ./guide/setup.txt -->
```

  <details id="terminal">
    <summary>Install from a terminal</summary>
    <p>This sets up Codex. Change <code>codex</code> to <code>claude</code> or <code>grok</code> for your client.</p>

<!-- @include: ./guide/start-with-a-prompt.md#install -->

  </details>
</section>

<section class="home-section quickstart">
  <div>
    <p class="eyebrow">In a new session</p>
    <h2>Tell jue what you want to do</h2>
    <p class="section-lead">Select <code>$jue</code> in Codex or type <code>/jue</code> in Claude Code, then describe your goal.</p>
    <a class="text-link" href="/en/guide/start-with-a-prompt.html#ask">More requests and checks →</a>
  </div>
  <ol>
    <li><span>01</span><div><strong>Discover and extract</strong><a href="/en/guide/discover-assets.html">Find recurring checks in this project and show me a draft. →</a></div></li>
    <li><span>02</span><div><strong>Capture and reuse</strong><a href="/en/guide/user-scope-and-reuse.html">Save Claude Code’s review skill and files here for Codex too. →</a></div></li>
    <li><span>03</span><div><strong>Sync devices</strong><a href="/en/guide/cross-device-sync.html">Take review to my other computer. Show me what would be shared first. →</a></div></li>
  </ol>
</section>

<section class="home-section split-section">
  <div>
    <p class="eyebrow">Ecosystem · Presets</p>
    <h2>One handoff process for two Agents</h2>
    <p class="section-lead">Package instructions, rules, commands, skills, subagents, hooks and MCP connections. Compare outputs for Claude Code and Codex.</p>
    <a class="text-link" href="/en/ecosystem/presets.html">Explore team presets →</a>
  </div>
  <div>
    <p class="eyebrow">Ecosystem · Plugins</p>
    <h2>Generate native configuration</h2>
    <p class="section-lead">Choose an adapter to generate project files, plugins or bundles from the same source.</p>
    <a class="text-link" href="/en/ecosystem/plugins.html">Browse plugins and adapters →</a>
  </div>
</section>

<section class="home-section">
  <p class="eyebrow">Verify the result</p>
  <h2>Can a new session find the capability you need and read its source files?</h2>
  <a class="text-link" href="/en/guide/agent-quickstarts.html">Check discovery by Agent →</a>
  <div class="adapter-grid">
    <article><span class="adapter-mark brand"><img src="/brands/claude.svg" alt="Claude" /></span><h3>Claude</h3><p>Skills, Agents, Rules, Hooks, and MCP</p></article>
    <article><span class="adapter-mark brand"><img src="/brands/openai.svg" alt="Codex" /></span><h3>Codex</h3><p>AGENTS.md, Skills, Agents, Hooks, and MCP</p></article>
    <article><span class="adapter-mark">G</span><h3>Grok Build</h3><p>Share project and user skills with Codex</p></article>
    <article><span class="adapter-mark">O</span><h3>OpenClaw</h3><p>AGENTS.md, Skills, Hooks, and MCP (workspace / compatible-bundle)</p></article>
    <article><span class="adapter-mark">H</span><h3>Hermes</h3><p>MEMORY.md, Skills, and MCP (workspace / skill-plugin)</p></article>
    <article><span class="adapter-mark">A</span><h3>Antigravity / Agy</h3><p>.agents, Rules, Skills, Hooks, and MCP (project / Plugin)</p></article>
  </div>
</section>

</div>
