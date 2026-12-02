# 命令行快速上手

本页面向需要项目级安装、多 Agent 同步和 CI 集成的用户。第一次只想先把任务做完，请从[复制一段 Prompt](./start-with-a-prompt.md)开始；下面的命令和配置属于进阶路径。

更完整的资产管理、跨设备同步、迁移和故障诊断见[日常使用手册](./daily-workflows.md)。

## 1. 安装

先安装 Jue、基础 Preset 和目标 Adapter。下面以 Claude Code 为例：

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
```

## 2. 初始化

在项目根目录运行：

```bash
npx jue init
```

初始化会询问是否创建配置、使用哪个 Preset，以及是否创建 `.ai/` 目录。已存在的
配置会被保留。初始化始终创建 `ai.config.js`：ESM 项目使用 `export default`，其他
项目通常使用 `module.exports`。

## 3. 选择目标

在配置中声明 Preset、Extension 和目标 Artifact：

```js
module.exports = {
  presets: ["base"],
  extensions: ["ai-jue-adapter-claude"],
  targets: {
    claude: { artifact: "project" },
  },
};
```

Preset 和 `.ai/` 提供目标无关的 Capability。`targets.<target>.artifact` 使用
Adapter metadata 声明的 Artifact ID，目标专属选项放在 `tools.<target>`。

## 4. 预览、检查和应用

```bash
# 查看将生成的目标文件，不写入
npx jue apply --adapter claude --dry-run

# 在提交前或 CI 中检查漂移和目标状态，不写入
npx jue apply --adapter claude --check

# 确认差异后写入 Artifact
npx jue apply --adapter claude

# 读取链接、Extension 和目标就绪状态
npx jue inspect --diagnostics
```

`--dry-run` 是人工复核点，始终保持零写入。`--check` 是可重复的质量门禁，发现
漂移、冲突、授权或确认问题时返回非零状态。正式 `apply` 负责原子写入并调用
Adapter 的原生确认路径。

## 5. 扩展到多个 Agent

安装其他 Adapter 后，将它们加入 `extensions` 和 `targets`，再用一次 `--all` 预览：

```bash
npm install -D ai-jue-adapter-codex ai-jue-adapter-openclaw
npx jue apply --all --dry-run
```

同一份 Canonical DSL 会分别转换为各目标 Artifact。每个目标的映射边界和已实现
能力见 [Agent 支持画像](../agents/)。
