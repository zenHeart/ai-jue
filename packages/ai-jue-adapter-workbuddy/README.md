# ai-jue-adapter-workbuddy

在包含 Claude 资产的项目中直接转换：

```sh
jue apply --from claude --adapter workbuddy --dry-run
jue apply --from claude --adapter workbuddy
jue apply --from claude --adapter workbuddy --check
```

项目资产使用 `.codebuddy/CODEBUDDY.md`、`.codebuddy/rules/`、`.workbuddy/{commands,skills,agents}/`、`.workbuddy/settings.json` 的命令型 hooks 和根目录 `.mcp.json`。打开项目并新建 WorkBuddy 任务，调用转换后的技能或指令。仅包含技能和 MCP 的配置也可使用 `--scope user` 写入用户的 `~/.workbuddy/skills/` 和 `~/.workbuddy/mcp.json`。技能目录中的引用文件、脚本和二进制附件随技能转换。

`--check` 检查文件差异。在 WorkBuddy 5.12.3 的本地验收中，新任务返回了记忆、规则、技能附件、命令和子代理各自的回执，`UserPromptSubmit` 也触发了测试 Hook。

## 在桌面任务中调用 MCP

WorkBuddy 5.12.3 的桌面任务从连接器管理器接收服务清单。项目根目录的 `.mcp.json` 供随附 CLI 使用。要把来源项目里的服务安装到当前桌面用户，显式选择用户作用域：

```sh
jue apply --from claude --adapter workbuddy --scope user --skip-unsupported --dry-run
jue apply --from claude --adapter workbuddy --scope user --skip-unsupported
```

此操作将来源项目的技能和 MCP 合并到用户目录；`--skip-unsupported` 允许跳过记忆、规则等项目专属资产，并在输出中列出跳过的部分。预览时核对需要在所有项目中可用的服务。对于本地 stdio 服务，请提供桌面进程能找到的可执行程序和脚本路径。

1. 写入 `~/.workbuddy/mcp.json` 后，正常退出并重新打开 WorkBuddy，使连接器管理器重新读取配置。
2. 打开「专家·技能·连接器 → 连接器 → 自定义连接器」，搜索刚转换的服务，核对启动命令或地址，只对所需服务点击「信任」并启用。配置变化后，按产品提示重新核对。
3. 在服务显示已启用工具后新建任务，要求调用指定工具并核对其实际返回值。`--check` 只检查文件差异。

格式依据（2026-12-12 核对）：[WorkBuddy 项目配置](https://www.codebuddy.cn/docs/workbuddy/From-Beginner-to-Expert-Guide/Function-Description/Project)、[技能格式](https://open.workbuddy.cn/docs/skill)、[Hook 格式](https://www.codebuddy.cn/docs/cli/hooks)。
