# jue-preset-base 规范

> 状态：Draft
> 版本：3.2.3

## 1. 定位

`jue-preset-base` 提供一个英文技能 `jue`，负责发现、沉淀、组合、适配和分享资产。npm 包声明 CLI、Claude Code 和 Codex 适配器依赖。

## 2. Canonical 结构

```text
packages/jue-preset-base/
├── AGENTS.md
├── commands/<command-id>/prompt.md
├── skills/jue/SKILL.md
├── skills/jue/references/
└── package.json
```

Command 元数据写入 prompt frontmatter，Skill 元数据写入 `SKILL.md` frontmatter。

## 3. 核心能力

### 3.1 全局元规则

`AGENTS.md` 规定意图澄清、架构优先、完整验证和可审查交付。

### 3.2 用户 Command 集合

| Command | 结果 |
| --- | --- |
| `impl` | 澄清、设计、实现、验证 |
| `fix` | 复现、根因、修复、回归 |
| `review` | 功能与非功能评审 |
| `refactor` | 保持行为的重构 |
| `explain` | 解释架构、数据流和约束 |
| `test` | 边界与失败路径测试 |
| `doc` | 面向用户的低负担文档 |

基础预设还包含性能优化命令 `optimize` 和安全检查命令 `security`。九个目录名就是 Canonical 命令 ID。通过 `jue apply --dry-run` 预览产物，再[按目标 Agent 核对](../guide/agent-quickstarts.md)。

### 3.3 一个公开技能

`skills/jue/SKILL.md` 按意图加载 `references/` 中的提取、复用、预设编写和同步步骤。每个流程都要先预览、确认范围并在新会话验证。
