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

## jue inspect

- `jue inspect --assets` 仅盘点。获准读取历史后加 `--sessions` 返回本地汇总。
- `jue inspect --sync --diagnostics` 检查纳管技能的本机修改。`--history` 查看同步历史。
- `jue inspect --extension ai-jue-adapter-codex --diagnostics` 检查受信扩展。见[测试夹具](./extension.md)。
