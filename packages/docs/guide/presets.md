# 官方预设

官方预设把可复用的协作流程和资产运营能力打包，供项目或团队使用。第一次使用
不需要安装任何包：先[复制一段 Prompt](./start-with-a-prompt.md)，直接在当前 Agent
中完成一个任务。

## 把官方工作流装进新项目 {#install-base}

下面以 Claude Code 为例。在有 `package.json` 的项目根目录运行，选择一个目标即可。

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
npx jue init --adapter claude --yes
npx jue apply --adapter claude --dry-run
```

预览列出将写入的项目文件。确认目录和内容后应用，再检查是否还有差异。

```bash
npx jue apply --adapter claude
npx jue apply --adapter claude --check
```

在项目中启动新的 Claude Code 会话，请它调用 `ai-jue` 技能审查一处改动。检查能否找到项目的 `.claude/skills/ai-jue/SKILL.md` 并按其中的步骤执行。若检查显示有差异，先重新预览；若文件已生成但会话找不到技能，先核对会话打开的项目目录。其他目标见[按 Agent 查路径](./agent-quickstarts.md)。

## npm 安装后能用什么？

已发布的 `jue-preset-base@1.2.0` 包含 `ai-jue` 协作技能和九个编码命令。例如，在 Claude Code 中用 `/review` 审查当前差异，或请 `ai-jue` 技能规划并验证一次改动。

### 九个命令

| Command | 用途 |
| --- | --- |
| `impl` | 实现新功能 |
| `fix` | 修复缺陷 |
| `review` | 审查代码 |
| `refactor` | 行为保持地重构 |
| `explain` | 解释代码与调用路径 |
| `test` | 补充测试 |
| `doc` | 编写文档 |
| `optimize` | 优化实现 |
| `security` | 检查安全风险 |


## jue-preset-internal（仓库内预设）

`jue-preset-internal` 用于 `ai-jue` 仓库自身的治理、自举和发布约束，不面向通用用户
安装。

- `base` 提供通用工程能力。
- `internal` 提供仓库治理与发布约束。

## 组合使用

```js
// ai.config.js
export default {
  presets: ["base", "team"],
};
```

`ai-jue` 按数组顺序加载，后加载的配置与前面的配置合并。
