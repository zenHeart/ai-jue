# 官方预设

官方预设把可复用的协作流程打包，供项目或团队使用。第一次使用不需要安装任何包：先[复制一段 Prompt](./start-with-a-prompt.md)，直接在当前 Agent 中完成一个任务。

## jue-preset-base

`jue-preset-base` 面向日常软件开发，包含一套 `ai-jue` Skill 和七个高频命令：实现、修复、解释、重构、审查、测试和文档。

### 先体验

- [实现一个新功能](./start-with-a-prompt.md#_1-实现一个新功能)
- [修复一个缺陷](./start-with-a-prompt.md#_2-修复一个缺陷)
- [合并前审查代码](./start-with-a-prompt.md#_3-合并前审查代码)
- [理解一个陌生项目](./start-with-a-prompt.md#_4-理解一个陌生项目)

这些 Prompt 可以单独复制使用，不需要先配置项目。

### 项目级安装

需要每次打开项目都自动带上工作流，或把同一套能力同步到多个 Agent 时，再安装基础预设：

```bash
npm install -D jue-preset-base
```

完整配置见[命令行快速上手](./getting-started.md)。

### 包含内容

| 能力 | 用途 |
| --- | --- |
| `ai-jue` Skill | 从目标确认到验证交付的统一协作流程 |
| `impl` | 实现新功能 |
| `fix` | 修复缺陷 |
| `review` | 审查代码 |
| `refactor` | 行为保持地重构 |
| `explain` | 解释代码与调用路径 |
| `test` | 补充测试 |
| `doc` | 编写文档 |

## jue-preset-internal（仓库内预设）

`jue-preset-internal` 用于 `ai-jue` 仓库自身的治理、自举和发布约束，不面向通用用户安装。

- `base` 提供通用工程能力。
- `internal` 提供仓库治理与发布约束。

## 组合使用

进阶用户可以在 `ai.config.js` 中组合多个预设：

```javascript
// ai.config.js
export default {
  presets: ['base', 'team']
}
```

`ai-jue` 按数组顺序加载，后加载的配置与前面的配置合并。
