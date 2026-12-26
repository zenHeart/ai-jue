# jue-preset-base

简体中文 · [English](README.en.md)

Jue 帮你发现已有的 Agent 能力，组装成[团队预设](https://jue.zenheart.site/guide/creating-a-preset.html)，再由适配器转换成各个 Agent 的原生文件。项目上下文、规则、命令、技能、子 Agent、Hooks 和 MCP 配置都可以一起维护。团队通过项目和预设版本同步变更，个人技能及附件还可以跨设备同步。技能是可调用的流程资产，其他能力也能独立发现、组合、适配和验证。

官方基础预设为每项内置能力提供一份稳定源文件。用户和第三方资产按原始 ID 与附件保留，升级时由 Jue 预览归属、差异和可回退的迁移结果。

这个 npm 预设包含 CLI 和 Codex、Claude Code 适配器。个人安装默认提供 `jue` 技能及其引用文件。项目组合基础预设时还会加载 `AGENTS.md` 和九个命令。团队可在自己的预设中增加规则、子 Agent、Hooks 和 MCP 配置。

## 复制给 Codex、Claude Code 或 Grok Build

```text
请为当前用户安装 Jue，并为当前 Codex、Claude Code 或 Grok Build 配置 jue 入口技能。先识别系统和当前 Agent，下载并检查对应脚本。仅在脚本和 jue-preset-base 均提供 3.2.6 时继续。
macOS 或 Linux 用 https://jue.zenheart.site/install.sh，传入 codex、claude 或 grok。Windows 用 https://jue.zenheart.site/install.ps1，传入 -Agent codex、-Agent claude 或 -Agent grok。
补齐用户级 Node.js 和 npm，将 jue 加入 PATH。保留项目文件和已有技能，同名差异先展示。核对 jue --version，确认安装器的 --base-skills 检查（--check）通过，当前 Agent 的 jue/SKILL.md 和 references/ 与所装基础预设一致。若沙箱阻止写入，只为本次安装请求授权。无法授权时，说明缺少什么，给我适合当前系统和 Agent 的终端安装命令。验证通过再继续。
回到当前目录运行 jue inspect --assets，列出 Agent 标记和可发现能力。想复用整套配置时，先问我来源和目标，再预览项目上下文、规则、命令、技能、子 Agent、Hook 和 MCP 的去向与缺项。只想复用一项时，推荐一个候选和验证方法。没有候选就请我示范一次。读取历史、安装到其他 Agent、安装系统工具、发布或开启后台同步前先问我。
```

新开会话，在 Codex 选择 `$jue`，在 Claude Code 输入 `/jue`，在 Grok Build 说“使用 jue 技能”。接着任选一句。

- 找出项目里最值得复用的一项能力，告诉我来源和附件。
- 把 review 和清单一起收进项目，同名先比较。
- 用团队清单配上本项目的检查要求，先预览给 Codex。
- 把 review 带到另一台电脑，先列出会离开本机的文件。

新开目标会话，让它读出附件中一行无敏感信息的文字，再和原件核对。

[安装](https://jue.zenheart.site/guide/start-with-a-prompt.html) · [组合](https://jue.zenheart.site/guide/presets.html) · [同步](https://jue.zenheart.site/guide/cross-device-sync.html) · [预设](https://jue.zenheart.site/ecosystem/presets.html) · [插件](https://jue.zenheart.site/ecosystem/plugins.html)
