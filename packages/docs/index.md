---
layout: home

title: Jue — 定义一次，适配所有 Agent
titleTemplate: false
---

<HomeHero locale="zh" />

<div class="jue-home">

<section class="home-section setup vp-doc" id="install" tabindex="-1">
  <p class="eyebrow">第一次使用</p>
  <h2>把提示词粘贴到 Codex、Claude Code 或 Grok Build</h2>
  <p class="section-lead">从空目录也可以开始。Agent 会检查环境，安装 Jue 的基础预设，并推荐一项可以复用的能力资产。</p>

```text
<!-- @include: ./guide/setup.txt -->
```

  <details id="terminal">
    <summary>用终端安装</summary>
    <p>默认给 Codex 安装。按客户端把 <code>codex</code> 换成 <code>claude</code> 或 <code>grok</code>。</p>

<!-- @include: ./guide/start-with-a-prompt.md#install -->

  </details>
</section>

<section class="home-section quickstart">
  <div>
    <p class="eyebrow">新会话中</p>
    <h2>只要告诉 jue 你想做什么</h2>
    <p class="section-lead">在 Codex 选择 <code>$jue</code>，或在 Claude Code 输入 <code>/jue</code>，接着说出目标。</p>
    <a class="text-link" href="/guide/start-with-a-prompt.html#ask">查看更多说法和验证方法 →</a>
  </div>
  <ol>
    <li><span>01</span><div><strong>发现与提取</strong><a href="/guide/discover-assets.html">找出这个项目里反复用到的检查，先给我看草稿。 →</a></div></li>
    <li><span>02</span><div><strong>沉淀与复用</strong><a href="/guide/user-scope-and-reuse.html">把 Claude Code 的 review 和附件存到项目，也给 Codex 用。 →</a></div></li>
    <li><span>03</span><div><strong>跨设备同步</strong><a href="/guide/cross-device-sync.html">把 review 带到另一台电脑，先列出会分享的文件。 →</a></div></li>
  </ol>
</section>

<section class="home-section split-section">
  <div>
    <p class="eyebrow">生态 · 预设</p>
    <h2>让两个 Agent 共用一套交接规范</h2>
    <p class="section-lead">把指令、规则、命令、技能、子 Agent、Hooks 和 MCP 连接放进预设，比较 Claude Code 与 Codex 的输出。</p>
    <a class="text-link" href="/ecosystem/presets.html">查看团队预设 →</a>
  </div>
  <div>
    <p class="eyebrow">生态 · 插件</p>
    <h2>按目标生成原生配置</h2>
    <p class="section-lead">选择适配器，把同一份资产生成为项目文件、插件或可分发的包。</p>
    <a class="text-link" href="/ecosystem/plugins.html">查看插件与适配器 →</a>
  </div>
</section>

<section class="home-section">
  <p class="eyebrow">验证结果</p>
  <h2>新会话能找到需要的能力并读到来源文件吗？</h2>
  <a class="text-link" href="/guide/agent-quickstarts.html">按 Agent 核对加载路径 →</a>
  <div class="adapter-grid">
    <article><span class="adapter-mark brand"><img src="/brands/claude.svg" alt="Claude" /></span><h3>Claude</h3><p>Skills、Agents、Rules、Hooks 与 MCP</p></article>
    <article><span class="adapter-mark brand"><img src="/brands/openai.svg" alt="Codex" /></span><h3>Codex</h3><p>AGENTS.md、Skills、Agents、Hooks 与 MCP</p></article>
    <article><span class="adapter-mark">G</span><h3>Grok Build</h3><p>与 Codex 共享项目和用户技能</p></article>
    <article><span class="adapter-mark">O</span><h3>OpenClaw</h3><p>AGENTS.md、Skills、Hooks 与 MCP（workspace / compatible-bundle）</p></article>
    <article><span class="adapter-mark">H</span><h3>Hermes</h3><p>MEMORY.md、Skills 与 MCP（workspace / skill-plugin）</p></article>
    <article><span class="adapter-mark">A</span><h3>Antigravity / Agy</h3><p>.agents、Rules、Skills、Hooks 与 MCP（project / Plugin）</p></article>
  </div>
</section>

</div>
