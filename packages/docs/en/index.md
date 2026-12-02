---
layout: home

title: Jue — Define once, adapt everywhere
titleTemplate: false
---

<HomeHero locale="en" />

<div class="jue-home">

<section class="home-section split-section">
  <div>
    <p class="eyebrow">TRY IT FIRST</p>
    <h2>Copy a Prompt. Start now.</h2>
    <p class="section-lead">
      No installation or setup required. Open the project directory in a coding Agent
      that can read project files, paste the Prompt, and add your task. It will inspect
      the project before planning, implementing, and verifying the result.
    </p>
    <a class="cta-button" href="/en/guide/start-with-a-prompt">Get the full Prompt</a>
  </div>
  <div class="code-window" aria-label="Starter Prompt example">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre role="region" aria-label="Copyable starter Prompt" tabindex="0"><code>You are my engineering collaborator.
Read the current project and restate my goal.
Give me a minimal plan, affected scope,
and verification approach. After I confirm,
implement in small steps, preserve behavior,
and report only checks that actually ran.
My task is: [describe the task]</code></pre>
  </div>
</section>

<section class="home-section">
  <p class="eyebrow">ONE STANDARD, MANY AGENTS</p>
  <h2>Your capabilities belong to you—not to one tool.</h2>
  <p class="section-lead">
    Jue sits between capability assets and concrete Agents. Maintain one reviewable
    capability set; Jue loads, merges, validates, and adapts it.
  </p>
  <div class="flow-grid" aria-label="Jue capability flow">
    <article><span class="flow-index">SOURCE</span><h3>Preset / .ai</h3><p>skills · agents · commands · rules · hooks · MCP</p></article>
    <div class="flow-arrow" aria-hidden="true">→</div>
    <article class="flow-core"><span class="flow-index">STANDARD</span><h3>Jue Canonical Model</h3><p>load · merge · validate · normalize</p></article>
    <div class="flow-arrow" aria-hidden="true">→</div>
    <article><span class="flow-index">NATIVE</span><h3>Agent Adapters</h3><p>Claude · Codex · Cursor · OpenClaw · Hermes</p></article>
  </div>
</section>

<section class="home-section split-section">
  <div>
    <p class="eyebrow">CAPABILITY SET</p>
    <h2>A Preset is not a template—it is a runnable capability set.</h2>
    <p class="section-lead">
      Target Agents may call it a plugin, extension, or skills pack. Jue unifies
      them one layer up: Presets hold content; Adapters absorb format differences.
    </p>
    <a class="text-link" href="/en/guide/creating-a-preset">Create your Preset →</a>
  </div>
  <div class="code-window" aria-label="Preset directory example">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre><code>jue-preset-team/
├── AGENTS.md
├── skills/
├── agents/
├── commands/
├── rules/
├── hooks/
└── tools/</code></pre>
  </div>
</section>

<section class="home-section">
  <p class="eyebrow">NATIVE OUTPUTS</p>
  <h2>One input, without sacrificing each Agent's native experience.</h2>
  <div class="adapter-grid">
    <article><span class="adapter-mark">C</span><h3>Claude</h3><p>Skills, Agents, Rules, Hooks, and MCP</p></article>
    <article><span class="adapter-mark">X</span><h3>Codex</h3><p>AGENTS.md, Skills, Agents, Hooks, and MCP</p></article>
    <article><span class="adapter-mark">Cu</span><h3>Cursor</h3><p>AGENTS.md, Rules, Skills, Subagents, Commands, Hooks, and MCP</p></article>
    <article><span class="adapter-mark">O</span><h3>OpenClaw</h3><p>AGENTS.md, Skills, Hooks, and MCP (workspace / compatible-bundle)</p></article>
    <article><span class="adapter-mark">H</span><h3>Hermes</h3><p>MEMORY.md, Skills, and MCP (workspace / skill-plugin)</p></article>
  </div>
</section>

<section class="home-section quickstart">
  <div><p class="eyebrow">PROJECT-LEVEL SETUP</p><h2>When you need the workflow installed in a project, complete three steps.</h2></div>
  <ol>
    <li><span>01</span><div><strong>Initialize</strong><code>npx jue init</code></div></li>
    <li><span>02</span><div><strong>Compose Presets</strong><code>presets: ['base', 'my-team']</code></div></li>
    <li><span>03</span><div><strong>Generate native outputs</strong><code>npx jue apply --all</code></div></li>
  </ol>
  <a class="cta-button" href="/en/guide/getting-started">Open the CLI Quick Start</a>
</section>

</div>
