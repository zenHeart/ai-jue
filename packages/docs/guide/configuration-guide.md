# 选择来源和覆盖顺序

先确定要复用的是一组资产、单个能力，还是只属于当前项目的内容。

| 需求 | 放在哪里 |
| --- | --- |
| 团队共用的一整套资产 | 用 npm 安装发布包或本地目录，在 `ai.config.js` 的 `presets` 中按顺序列出 |
| 从外部取一个技能 | `capabilities` 指向 `file:`、`npm:` 或 `github:` 来源，参见[来源格式和锁定](../specs/capability-source.md) |
| 项目独有内容 | `.ai/` 目录或配置内联字段 |
| 指定信任的适配器 | `extensions` 显式列出允许执行的包，省略时自动发现已安装的适配器 |
| 指定目标和写入位置 | `targets` 选择产物与作用域，`tools` 存放各 Agent 专有选项 |

## `"base"` 是什么？

`presets: ["base"]` 中的字符串是包名简写，Jue 会解析已安装的 `jue-preset-base`。临时覆盖一句话可以用内联字段。要长期复用的技能建议放在 `.ai/skills/review/SKILL.md`，用 `description` 写清使用时机，正文记录做法，附件跟它一起维护。只用[基础技能](./start-with-a-prompt.md)可以直接开始，无需写配置。

从 2.7.0 起，内联 `prompt` 可以覆盖下层文件的 `content`。同一技能只写一个正文字段，其他路径的附件继续保留。

省略技能的 `name` 或 `description` 时，Jue 用技能标识作为名称，并以 `Run the <id> skill.` 补齐描述。写明适用场景能让 Agent 更容易选中它。

## 同名资产的顺序

[组合示例](./presets.md#compose)中，`team` 的同名字段可以覆盖 `base`。项目 `.ai/` 又高于两者。完整顺序从低到高如下。

1. `presets` 按数组顺序展开，每个包先读依赖预设，再读自己的内容。
2. `.ai/` 与根 `AGENTS.md` 中用户维护的上下文。
3. `extends` 引用的本地文件。
4. 项目 `capabilities` 引用。
5. 项目配置中的内联字段。

普通对象按键递归合并，数组和标量采用后面的值。`context.global` 按层追加。建议显式列出预设，省略 `presets` 时会尝试解析 `base`，显式数组至少要有一项。完整字段见[项目配置](../reference/project-config.md)。

## 配置和目标在两个目录

在目标项目运行以下命令。把 `../project` 替换为已安装依赖的来源项目。配置、预设和 `.ai/` 从来源解析，Claude Code 文件写入当前目录。

```bash
npx jue apply --config ../project --adapter claude --dry-run
npx jue apply --config ../project --adapter claude
npx jue apply --config ../project --adapter claude --check
```
