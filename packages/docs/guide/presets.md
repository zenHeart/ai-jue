# 官方预设

官方预设把可复用的协作流程和资产运营能力打包，供项目或团队使用。第一次使用
不需要安装任何包：先[复制一段 Prompt](./start-with-a-prompt.md)，直接在当前 Agent
中完成一个任务。

## jue-preset-base

`jue-preset-base` 面向日常软件开发与 AI 资产管理，包含四个 Skill 和九个高频命令。

### 四个 Skill

| Skill | 用途 |
| --- | --- |
| `ai-jue` | 从目标确认到验证交付的统一协作流程 |
| `jue-extract` | 盘点、脱敏并把现有 Agent 资产抽离到 `.ai/` |
| `jue-sync-local` | 跨 Agent、项目或用户空间预览、应用和验证 |
| `jue-sync-remote` | 隐私检查、Git 同步与新设备冻结恢复 |

Skill 是用户入口，CLI 与 Adapter 是底层执行能力。用户描述目标，Skill 负责盘点、
预览、确认和验证，不另写一套转换逻辑。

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

### 项目级安装

```bash
npm install -D jue-preset-base
```

完整配置见[快速上手](./getting-started.md)。安装后用自然语言提出“整理这个项目的
AI 资产”“同步到 Codex”或“在新机器恢复”，对应 Skill 会调用核心命令完成流程。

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
