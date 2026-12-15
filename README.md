# ai-jue

**Define once. Adapt everywhere.**

[English](README.en.md) · 简体中文

找到散落在项目和个人目录里的技能、规则和 MCP 配置，把它们沉淀为一份可维护的来源。按同一套约定组合本地与 npm 预设，再生成不同 Agent 能读取的原生文件。

## 第一次用，先粘贴一段提示词

在 Codex 或 Claude Code 粘贴下面一段。可以从空目录开始。

```text
请为当前用户安装 Jue 和当前 Codex 或 Claude Code 的基础技能。先识别系统和当前 Agent，下载并检查对应脚本。
macOS 或 Linux 用 https://jue.zenheart.site/install.sh，传入 codex 或 claude 和 zh。Windows 用 https://jue.zenheart.site/install.ps1，传入 -Agent codex 或 -Agent claude 和 -Lang zh。
允许补齐用户级 Node.js、npm 并将 jue 加入 PATH。保留项目文件和已有技能，同名差异先展示。用新终端或用户安装路径验证 jue --version 和四个技能。
回到当前目录运行 jue inspect --assets，推荐一项能复用的技能和验证方法。没有候选就请我示范一次。读取历史、安装到其他 Agent、安装系统工具、发布或开启后台同步前先问我。
```

新开会话，选择 `$ai-jue`（Codex）或 `/ai-jue`（Claude Code），说“找一个值得复用的技能，先给我看预览”。

[终端安装](https://jue.zenheart.site/guide/start-with-a-prompt.html#terminal) · [日常用法](https://jue.zenheart.site/guide/start-with-a-prompt.html#ask) · [预设](https://jue.zenheart.site/ecosystem/presets.html) · [插件](https://jue.zenheart.site/ecosystem/plugins.html)

## 把 Claude Code 技能直接用到 Codex

推荐 Node.js 22.12+ 和 npm。在有 `package.json` 和 `.claude/skills/review/` 的项目中运行。没有现成技能时，先[创建一个带附件的示例](https://jue.zenheart.site/guide/getting-started.html)。

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex
npx jue apply --from claude --adapter codex --dry-run
```

核对预览中的全部文件。示例应有 `.agents/skills/review/SKILL.md` 和 `references/check.md`。

```bash
npx jue apply --from claude --adapter codex
npx jue apply --from claude --adapter codex --check
```

`--check` 返回 0 表示文件一致。在此项目新开 Codex 会话，用 `$` 找到 `review`，调用技能读出附件标记。

## 在一处维护，多处复用

在上面的项目提取资产。预览覆盖来源中可识别的全部内容。核对文件数和冲突后再收录。

```bash
npm install -D jue-preset-base
npx jue init --from claude --dry-run --yes
```

```bash
npx jue init --from claude --adapter codex --yes
```

技能和附件保存在 `.ai/skills/review/`。默认配置加载 npm 上的 `jue-preset-base`。如果团队还有一个[本地预设](https://jue.zenheart.site/guide/presets.html)，安装 `../team` 并把 `ai.config.js` 中的 `presets` 设为 `["base", "team"]`。

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

项目正文和同路径附件优先，团队独有的附件会保留。以后修改来源，再为所需目标生成。

## 接下来想做什么？

| 我的场景 | 操作 |
| --- | --- |
| 不知道项目里有哪些资产 | [查找项目文件和个人技能](https://jue.zenheart.site/guide/discover-assets.html) |
| 需要多人维护同一份技能 | [提取到 `.ai/`](https://jue.zenheart.site/guide/migration.html) |
| 团队和项目有同名技能 | [组合预设并核对覆盖结果](https://jue.zenheart.site/guide/presets.html) |
| 多个项目共用或取回一个技能 | [选择用户或项目目录](https://jue.zenheart.site/guide/user-scope-and-reuse.html) |
| 换一台电脑 | [用私有 Git 仓同步个人技能](https://jue.zenheart.site/guide/cross-device-sync.html) |
| 目标中找不到技能 | [核对 Agent 实际加载](https://jue.zenheart.site/guide/agent-quickstarts.html) |

**为什么叫「诀」？** 诀是从实践中提炼出来、下次能再用的方法。Jue 让这些方法跟着你走。

[npm](https://www.npmjs.com/package/ai-jue) · [开发指南](DEVELOPER.md) · [MIT](LICENSE)
