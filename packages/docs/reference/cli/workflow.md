# 核心工作流

先[找出可以复用的能力](../../guide/start-with-a-prompt.md)。以下操作供手动控制和自动化使用。

## jue init

- `jue init --from claude --skill review --dry-run` 预览项目技能收录。用 `--scope user` 读取个人技能，用 `--destination user` 写入个人来源。核对 `files` 和 `conflicts`，确认后去掉预览参数。
- `jue init --adapter codex --yes` 以默认预设 base 初始化项目配置。使用 `--from` 选择整套原生资产时先预览全部文件。
- 首次生成配置时，`jue init --from <package#adapterId> --yes` 默认把选中的 Adapter 设为目标。单 Adapter 包可直接填包名。要把收录的内容交给 Codex，追加 `--adapter codex`。检查 `jue.config.js` 中的 `extensions` 和 `targets`，再运行 `jue apply --dry-run`。
- 已有项目显式声明来源 Adapter 和转换 Extension 后，使用 `jue init --from <adapter> --dry-run` 预览收录的 Extension 值；去掉预览参数后保存到 `.agents/extensions.json`，`jue apply` 使用已声明的 Capability 注册表重新校验。不同内容的已有文件不会被覆盖。当前该收录入口使用项目作用域和默认 Artifact。
- `jue init --sync-tools git --dry-run` 检查 Git，`github` 同时检查 GitHub CLI。安装需授权。

## jue apply

- 使用第三方 Extension 时，`jue apply --check` 在文件计划无差异时还会读回所选扩展能力。缺失、值不同或无法读取都会失败。写入后的读回失败会触发整批回滚。另在目标 Agent 中核对原生加载。
项目可以从 [`jue.config.js`](../project-config.md)、`.agents/` 中的原创资产或 `AGENTS.md` 指令开始。缺少这些来源时，预览、检查和写入均返回 `1`。请在来源目录运行 `jue inspect --assets` 核对。要从另一款 Agent 直接转换，用 `--from` 指定来源。

- `jue apply --base-skills --adapter codex --scope user` 安装个人入口。
- `jue apply --skill review --adapter claude --dry-run` 只预览指定技能。确认后去掉 `--dry-run`，再加 `--check` 核对文件。
- `--config` 选择来源，`--scope project|user` 选择目标。`--from` 直接读原生来源。`--all` 处理全部启用目标，`--skip-unsupported` 跳过不支持的类型，`--artifact` 选择产物形态。
- 直接转换时，来源和目标共用的项目指令保留在原位。改写来源的 [共享指令冲突](../../guide/local-preset-development.md#shared-instructions) 会在写入前停止整批操作。
- `--watch` 监听项目来源。团队安装先看[冻结重建](./capability.md)，个人接收用 [`jue apply --sync`](../../guide/cross-device-sync.md)。

联合预览、检查和写入都会比较同一路径的输出。两个目标要求不同的内容时，配置冲突返回 `1`，保留原文件。共用项目指令时，即使其中一端已是最新，也要核对另一端想写入的内容。见[共享指令示例](../../guide/local-preset-development.md#shared-instructions)。

### 谁可以更新副本？ {#copy-ownership}

从 CLI 3.2.3 起，完整应用、预览和检查会提示项目或用户平铺技能目录中，本机记录可核验的同源旧副本。配置明确给出空技能集时也会检查。请核对作用域、Adapter、相对路径和文件状态。单项安装（`--skill`、`--base-skills`）、个人同步、插件和分类目录各自单独核对。[查看改名示例](../../guide/local-preset-development.md#retained-skills)。

执行 `jue apply --from claude --adapter codex` 后，同一个已安装的来源包也可以用 `claude-code` 或包名选择。Jue 根据工作区、配置根、实际包名和位置、Adapter ID 及声明的项目布局判断已记录副本的来源。原位升级包版本保留该身份。自定义 Adapter 改变内部读取逻辑时，需另行核对实际输入路径。

目标未改而来源有更新时，写入前 `--check` 返回 `3`，应用后返回 `0`。提供方更换、目标有本地编辑或直接转换的旧记录只保存了命令拼写时，更新停止并返回 `1`。多目标检查优先报告来源冲突。请一并保留文件、本机状态和锁文件。在独立空项目中重新生成并逐项比较，确认后在新副本中继续使用。原项目留作回退。

### 单独移走或恢复旧技能

指定一个 `--adapter`、明确的 `--scope`，再选择 `--retire-skill ID` 或 `--restore-skill ID`。使用完整来源及已安装的 Adapter，先完成待写入的更新。退役要求完整且非空的技能集。移除最后一个技能时保留原件，交由人工复核。加 `--dry-run` 预览，用 `--confirm-plan` 和本次确认码仅移动选中的目录。确认命令追加 `--check` 可只读检查。待执行返回 `3`，已完成返回 `0`，冲突返回 `1`。

请同时保留本机记录和用户运行目录（默认 `~/.ai-jue`）中的 `backups/retired/` 备份。项目副本的记录保存在项目运行目录中。同一文件系统内移动可保留嵌套文件及权限。恢复要求原位置空闲。文件、归属或计划变化时，保留两处内容并逐项比较后重试。共享根、未知使用者、插件、分类技能和个人同步需单独核对。[查看改名示例](../../guide/local-preset-development.md#retained-skills)。

### 共享输出

两个已选 Adapter 对整份文件或同一 Markdown 管理区有不同要求时，即使一端已经满足，预览、检查和应用也会返回 `1`。Core 映射在写入规划时报告仍需保持原样的路径。自定义写入器可以用 `context.keepFile?.("shared.md")` 声明需要保留的文件。自定义写入器未声明的路径需单独核对。

从 3.2.5 起，多个目标可以通过标准 JSON 映射共同更新同一文件的不同顶层字段。按名称管理的条目（如 MCP 服务）逐项比较完整定义，点号属于名称。相同的本地定义沿用原归属。遇到冲突时，在单独工作区逐项比较来源和目标，或改用新名称。保留其他设置和原运行记录。

项目和工作区中，Jue 创建平铺 Markdown 文件和映射的 JSON 字段时会记录来源和参与的 Adapter。后续修改需要来源相同、目标未被编辑且所有已记录的使用者都参与。本次省略的规则、命令、子 Agent 和具名服务保留原位，完整预览时核对保留项。已有文件缺少可核验记录时，请用空目标比较。插件构建、自定义写入器和其他格式需单独核对。

### 解除一项使用者登记 {#detach}

按[共享副本示例](../../guide/local-preset-development.md#detach)指定一个保留的 Adapter、明确的作用域和当前完整来源。把 `--detach-consumer` 和 `--shared-asset` 配对，一次选择一项仍在使用且签名有效的技能目录、映射 Markdown 或 JSON 内容。最后一个使用者必须保留。遇到本地修改、待应用变更、过期确认或写入方不明确时返回 `1`，先对照来源和本地副本。曾经共享的项继续受退役保护。重新共同应用可以恢复登记，再次变更需重新预览。

### 退役或恢复一项映射输出 {#output-moves}

按[操作示例](../../guide/local-preset-development.md#retained-outputs)指定一个 Adapter、明确的作用域和仍有其他映射输出的完整来源。签名记录绑定来源、已安装的写入方、作用域、路径和 JSON 键。旧记录请在改名前，用仍含该项的原始完整配置重新应用。无法核验时保留原件。

一次处理一个平铺 Markdown 文件（命令、规则或子 Agent）、一个映射的 JSON 字段（例如整个 hooks 字段）或一项具名服务。先核对完整范围。多个已登记使用者、创作源文件、插件、管理区和未登记的写入器需要单独核对。省略只会保留副本。目标被编辑、恢复位置被占用、计划变化或备份异常时停止，返回 `1`。

退役仅将所选内容备份到用户运行目录的 `backups/retired/` 下。按原件的敏感程度保护备份，恢复后继续保留签名记录、备份和锁文件。JSON 排版可能变化。核对原提供方，重启 Agent 检查发现和信任状态。

## jue inspect

- `jue inspect --assets` 仅盘点。获准读取历史后加 `--sessions` 返回本地汇总。
- `jue inspect --sync --diagnostics` 检查纳管技能的本机修改。`--history` 查看同步历史。
- `jue inspect --extension ai-jue-adapter-codex --diagnostics` 检查受信扩展。见[测试夹具](./extension.md)。
