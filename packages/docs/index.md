---
layout: home

title: Jue — 定义一次，适配所有 Agent
titleTemplate: false
---

<HomeHero locale="zh" />

<div class="jue-home">

<section class="home-section split-section">
  <div>
    <p class="eyebrow">发现已有资产</p>
    <h2>换到 Codex，带上用惯的 Claude Code 技能。</h2>
    <p class="section-lead">先看项目里有哪些技能、规则和附件值得保留。安装两端的适配器，预览 Codex 将收到的文件，再决定写入哪些目标。</p>
    <a class="text-link" href="/guide/discover-assets">从项目和用户目录查找 →</a>
  </div>
  <div class="code-window">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre role="region" aria-label="发现已有资产" tabindex="0"><code>npx jue apply --from claude --adapter codex --dry-run
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check</code></pre>
  </div>
</section>

<section class="home-section split-section">
  <div>
    <p class="eyebrow">一次沉淀，多处复用</p>
    <h2>团队共享清单，项目保留自己的要求。</h2>
    <p class="section-lead">把技能沉淀到 .ai/。通用预设从 npm 安装，团队预设从本地目录加载。两者遵循同一套约定。项目可以覆盖技能正文，同时沿用团队附件。</p>
    <a class="text-link" href="/guide/presets">查看同名技能如何合并 →</a>
  </div>
  <div class="code-window">
    <div class="code-window-bar"><span></span><span></span><span></span></div>
    <pre role="region" aria-label="一次沉淀，多处复用" tabindex="0"><code>npm install -D jue-preset-base ../team
// ai.config.js
module.exports = {
  presets: ["base", "team"]
}</code></pre>
  </div>
</section>

<section class="home-section quickstart">
  <div>
    <p class="eyebrow">继续复用</p>
    <h2>下一次更新，改哪一份？</h2>
  </div>
  <ol>
    <li><span>01</span><div><strong>随项目维护</strong><code>.ai/skills/review/</code><a class="text-link" href="/guide/migration">沉淀项目资产 →</a></div></li>
    <li><span>02</span><div><strong>我在多个项目都用</strong><code>--scope user</code><a class="text-link" href="/guide/user-scope-and-reuse">选择用户或项目目录 →</a></div></li>
    <li><span>03</span><div><strong>换电脑继续用</strong><code>jue apply --sync</code><a class="text-link" href="/guide/cross-device-sync">同步个人技能和附件 →</a></div></li>
  </ol>
</section>

<section class="home-section">
  <p class="eyebrow">验证结果</p>
  <h2>新会话能找到技能、读到附件吗？</h2>
  <a class="text-link" href="/guide/agent-quickstarts">按 Agent 核对加载路径 →</a>
  <div class="adapter-grid">
    <article><span class="adapter-mark brand"><img src="/brands/claude.svg" alt="Claude" /></span><h3>Claude</h3><p>Skills、Agents、Rules、Hooks 与 MCP</p></article>
    <article><span class="adapter-mark brand"><img src="/brands/openai.svg" alt="Codex" /></span><h3>Codex</h3><p>AGENTS.md、Skills、Agents、Hooks 与 MCP</p></article>
    <article><span class="adapter-mark">G</span><h3>Grok Build</h3><p>通过 cursor 兼容布局加载项目技能</p></article>
    <article><span class="adapter-mark">O</span><h3>OpenClaw</h3><p>AGENTS.md、Skills、Hooks 与 MCP（workspace / compatible-bundle）</p></article>
    <article><span class="adapter-mark">H</span><h3>Hermes</h3><p>MEMORY.md、Skills 与 MCP（workspace / skill-plugin）</p></article>
    <article><span class="adapter-mark">A</span><h3>Antigravity / Agy</h3><p>.agents、Rules、Skills、Hooks 与 MCP（project / Plugin）</p></article>
  </div>
</section>

</div>
