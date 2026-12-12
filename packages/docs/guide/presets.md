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

在当前项目启动新的 Claude Code 会话，输入 `/jue-`，候选项应包含 `jue-extract`、`jue-sync-local`、`jue-sync-remote`。再输入 `/ai-jue` 查找协作技能。若缺少某项，先用 `npm ls jue-preset-base` 核对安装版本，再核对 Claude Code 打开的目录是否就是执行 `apply` 的项目。其他目标见[各 Agent 加载四个 Skill 的步骤与实测结果](./agent-quickstarts.md#four-skills)。

## npm 安装后能用什么？

`jue-preset-base@1.3.0` 包含四个双语技能和九个编码命令。按眼前要做的事选一个技能即可。

| 我想做什么 | 选哪个技能 | 可以这样问 |
| --- | --- | --- |
| 开发或审查一处改动 | `ai-jue` | “审查当前差异，告诉我怎么验证最重要的问题。” |
| 从项目中整理可复用的规则和技能 | `jue-extract` | “盘点这个项目的 Claude 资产，预览哪些内容会写入 `.ai/`。” |
| 把已有资产用到另一个 Agent 或本机项目 | `jue-sync-local` | “预览这些技能同步到 Codex 后会改哪些文件。” |
| 换设备后恢复同一套资产 | `jue-sync-remote` | “检查资产仓库里哪些内容适合共享，列出在新电脑恢复锁定版本的步骤。” |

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
