# 把项目资产沉淀到 .ai/

[直接适配](./getting-started.md)适合试用。要让多个 Agent 跟随同一份修改，可以把来源提取到 `.ai/`。这个目录按技能、规则等类型存放项目内容，便于和代码一起审查。

## 1. 检查提取范围

沿用入门项目，在根目录运行以下命令。`base` 是默认预设，提前安装可以在锁文件中核对版本。

```bash
npm install -D jue-preset-base
npx jue init --from claude --dry-run --yes
```

项目提取覆盖来源适配器识别的全部内容。示例技能和附件对应两个文件。遇到冲突时先比较来源与 `.ai/`，手工合并需要的差异。只想选取一个用户技能时，走[个人技能收录](./user-scope-and-reuse.md#capture)。

## 2. 保存来源

```bash
npx jue init --from claude --adapter codex --yes
```

检查 `.ai/skills/review/SKILL.md` 和 `references/check.md`。首次初始化还会创建 `ai.config.js`。已有配置会保留，核对其中的 `presets`、`extensions` 和 `targets`。审查敏感内容后，把来源、配置、依赖声明和锁文件一起纳入版本控制。

## 3. 从共同来源生成

```bash
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

此时读取配置和 `.ai/`。沿用默认 `base` 时，预览还会列出四个预设技能、`AGENTS.md` 和 `.codex/hooks.json`。Codex 对九个命令提示降级，核对[支持范围](../agents/codex.md)后再决定是否应用。

以后修改 `.ai/skills/review/`，再为各目标预览和生成。保留原始文件到[新会话验证](./agent-quickstarts.md)结束。需要引入团队默认值时，接着[组合预设](./presets.md)。
