# 快速上手：把现有资产适配到新 Agent

本页从真实项目出发：把已有 Claude Code 资产抽离为 Canonical 来源，再生成 Codex
原生配置。你只需要确认预览结果，不需要先学习内部模型。

> 只想先完成一个开发任务？[复制一段 Prompt](./start-with-a-prompt.md)，无需安装。

**先选一条你认得出来的来源资产。** 例如 `.claude/rules/` 里的一条规则，或 `.claude/skills/` 里的一个技能。若 Claude Code 项目只有根目录的 `CLAUDE.md`，npm 版 Claude Adapter 2.3.0 依靠 `.claude/` 目录识别项目布局。创建这个空目录，再运行预览。看到至少一个待抽离文件后再继续。新项目还没有资产时，可以[直接安装官方工作流](./presets.md#install-base)。

## 1. 安装

在项目根目录安装 Jue、基础 Preset 和来源与目标 Adapter：

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude ai-jue-adapter-codex
```

## 2. 抽离现有资产

先预览。`--dry-run` 不写配置、`.ai/` 或目标文件：

```bash
npx jue init --from claude --dry-run --yes
```

预览会列出来源、将写入 `.ai/` 的文件、冲突和排除项。确认后落盘：

```bash
npx jue init --from claude --yes
```

该命令同时创建最小 `ai.config.js` 和 `.ai/`。项目为 ESM 时配置使用
`export default`，其他项目使用 `module.exports`。已有配置不会被覆盖。

## 3. 适配到目标 Agent

查看 Codex 将创建或修改的文件：

```bash
npx jue apply --adapter codex --dry-run
```

确认差异后正式应用，并检查结果：

```bash
npx jue apply --adapter codex
npx jue apply --adapter codex --check
npx jue inspect --diagnostics
```

`--dry-run` 与 `--check` 都是只读操作。正式 `apply` 原子写入 Artifact，并调用
Adapter 的原生确认路径。最后让 Codex 实际读取一个生成后的 Skill 或规则，确认能被发现。

## 4. 应用到多个 Agent

安装其他 Adapter，并把它们加入配置的 `extensions` 与 `targets`：

```bash
npm install -D ai-jue-adapter-cursor ai-jue-adapter-openclaw
npx jue apply --all --dry-run
npx jue apply --all
```

某个目标静态声明不支持的能力默认使整次执行失败。确认影响后，可以显式跳过：

```bash
npx jue apply --all --skip-unsupported
```

被跳过的能力名称和数量会打印为结构化告警；其他错误仍会失败。

## 5. 从个人资产库应用

资产可以保存在当前项目之外。`--config` 接受配置文件或资产仓库目录：

```bash
npx jue apply --config /path/to/asset-repo --adapter codex --dry-run
npx jue apply --config /path/to/asset-repo --adapter codex
```

Preset、`.ai/`、Capability 与 lock 从资产仓库解析，Artifact 仍写入当前项目。

## 下一步

- [提升到用户空间，跨项目复用](./user-scope-and-reuse.md)
- [跨设备同步与新机恢复](./cross-device-sync.md)
- [官方预设与内置资产运营 Skill](./presets.md)
- [零安装 Prompt 体验](./start-with-a-prompt.md)
