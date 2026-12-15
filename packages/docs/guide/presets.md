# 组合 npm 预设、本地预设和项目资产

团队共享通用检查清单，每个项目还有自己的要求。把共享内容组织成一组可安装的资产，称为预设（Preset）。Jue 按同一套[目录和字段约定](../reference/preset-manifest.md)读取发布包与本地包，项目在 `.ai/` 维护差异。

## 给已有技能加上团队清单 {#compose}

接着[项目提取示例](./migration.md)。项目已有 `.ai/skills/review/`，其中的 `references/check.md` 包含 `test marker`。在项目旁创建 `team/`，按下表写入四个文件。

| `../team/` 下的文件 | 内容 |
| --- | --- |
| `package.json` | `{"name":"jue-preset-team","version":"1.0.0","private":true}` |
| `skills/review/SKILL.md` | 复制项目的技能文件，将正文改为 `Team review` |
| `skills/review/references/check.md` | `team default` |
| `skills/review/references/team.md` | `team marker` |

回到项目目录，安装 npm 发布的 `base` 和本地的 `team`。

```bash
npm install -D jue-preset-base ../team
```

在已有 `ai.config.js` 中把 `presets` 改为 `["base", "team"]`，保留其他配置。最小 CommonJS 示例见下方。ES 模块项目使用 `export default`。

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  targets: { codex: { artifact: "project" } }
}
```

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

## 哪份内容会生效？

Jue 依次读取 `base`、`team` 和项目 `.ai/`。检查 `.agents/skills/review/`，同一个技能只生成一个目录。

| 文件 | 应该看到 | 原因 |
| --- | --- | --- |
| `SKILL.md` | `Read references/check.md…` | 同名技能的项目正文优先 |
| `references/check.md` | `test marker` | 同一路径采用项目附件 |
| `references/team.md` | `team marker` | 团队独有的附件保留 |

改一次 `../team/skills/review/references/team.md`，再次预览。使用 npm 默认本地链接时，预览只需更新这一个附件。需要单独引用一个远程技能时，见[配置与优先级](./configuration-guide.md)。

## 空项目直接用官方预设 {#install-base}

在另一个有 `package.json` 的空项目中，以 Claude Code 为例。预览后逐项核对目标文件，再执行写入。

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

新开 Claude Code 会话，输入 `/jue-` 查找 `jue-extract`（提取）、`jue-sync-local`（本机复用）和 `jue-sync-remote`（跨设备复用）。第四个技能 `ai-jue` 用于开发协作。包中还含九个编码命令。见[各 Agent 的加载方法](./agent-quickstarts.md#four-skills)。
