# 验证新会话用了哪一份技能

## 找到入口 {#jue-skill}

在新会话的技能列表中选择 `jue`。Codex 用 `$jue`，Claude Code 用 `/jue`。说“只盘点，不修改。告诉我 review 在哪几个位置，哪个适合当前项目”。

在 Grok Build 直接说“使用 jue 技能”。在本机用 `grok inspect --json` 核对实际加载的位置，对外只分享验证结论。

## 技能同名或找不到时 {#which-copy}

如果已经安装了个人入口，先检查项目里的副本。以下命令适用于本地安装了 Jue 的项目。全局安装时直接运行 `jue inspect --assets --adapter codex`。按需将 `codex` 换成 `claude` 或 `grok`。

```bash
npx jue inspect --assets --adapter codex
```

在 `skills` 里找到技能名，按 `locations` 核对目录。`sameName: true` 表示盘点发现多份同名文件。先比较正文和附件，确认哪些由团队维护、哪些属于个人。不同客户端可能需要各自的副本。保留原件，给用途不同的技能取不同名称。

2026-12-22 在 macOS 用 Jue 3.1.4 将同一份 `jue` 写入项目和个人目录，得到以下结果。

| 客户端 | 实测与下一步 |
| --- | --- |
| Codex 0.179.0 | `skills/list` 同时列出两个启用项。核对 `.agents/skills` 和 `~/.agents/skills`，再决定使用哪一份。 |
| Claude Code 2.1.353 | 初始化清单只列出一项。用下方附件检查确认实际来源。 |
| Grok CLI 1.0.116 | `grok inspect --json` 中 `projectTrusted` 为 `false` 时，只列出了用户副本。检查 `skills[].source.type` 和 `skills[].source.path`。保留现有信任设置。 |

2026-12-25 用 npm 的 `jue-preset-base@3.2.0` 在空项目放置 `.agents/skills/jue` 及四个引用文件。Windows 和 Linux 的 Grok CLI 1.0.116、macOS 的 1.0.117 均报告 `projectTrusted: false`，均未列出项目副本。请按来源路径核对，单凭同名条目无法确认加载了项目内容。Grok Build 2.x 的交互选择和实际调用仍[待验证](https://github.com/zenHeart/ai-jue/issues/63)。

## 验证附件

1. 用[示例](./getting-started.md)的检查清单，给正文之外的附件写入独有的非敏感标记。
2. 在目标项目另开会话，选中 `review`，请它返回 `references/check.md` 的第一行。提问时保留答案。
3. 核对实际文件路径和返回内容。项目目录与个人目录都有同名技能时，先确认加载位置再改动。

文件一致、客户端列出技能、新会话读回附件是三项独立结果。支持范围见[插件目录](../ecosystem/plugins.md)。
