# jue-preset-base 规范

> 状态：Draft
> 版本：1.4.0

## 1. 定位

`jue-preset-base` 提供四个双语技能，负责发现、沉淀、组合、适配和分享资产。npm 包声明 CLI、Claude Code 和 Codex 适配器依赖。
## 2. Canonical 结构

```text
packages/jue-preset-base/
├── AGENTS.md
├── AGENTS.en.md
├── commands/<command-id>/prompt.md
├── commands/<command-id>/prompt.en.md
├── skills/<skill-id>/SKILL.md
├── skills/<skill-id>/SKILL.en.md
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

存储 ID 就是 Canonical command ID。

### 3.3 资产运营 Skill

| Skill | 结果 |
| --- | --- |
| `ai-jue` | 根据当前 Agent 和资产范围选择流程 |
| `jue-extract` | 盘点重复主题，脱敏收录项目或用户技能 |
| `jue-sync-local` | 跨 Agent、项目或用户空间预览、应用和验证 |
| `jue-sync-remote` | 隐私检查、Git 同步与新设备冻结恢复 |

Skill 只编排用户交互与验证；转换和写入由 ai-jue CLI 与 Adapter 完成。

### 3.4 扩展 Command

`optimize` 和 `security` 可以作为普通 command 分发，但不改变 Canonical 类型。

### 3.5 Commit 建议

Commit type 只是 command 输出建议，不是 Capability 或执行副作用。是否提交始终由
用户决定。

## 4. 双语一致性

`AGENTS.md`/`AGENTS.en.md`、prompt 和 `SKILL.md`/`SKILL.en.md` 语言变体必须语义等价；
语言不能改变行为、权限或验收标准。

## 5. 质量目标

`review` 命令以评审零修改为质量方向；它是方向，不是保证，文档和输出不得把
它描述为已达成事实。
