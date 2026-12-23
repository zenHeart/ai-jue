# 按用户选择的范围适配

1. 使用 `jue inspect --assets` 的清单。多套配置并存时，用 `--adapter` 指明当前 Agent，核对 `active`。例如 `agy` 对应 `antigravity`，`claude-code` 对应 `claude`。以明确请求为先，未知时根据当前 Agent 和范围推荐目标。若 `compatibility` 发现其他 Agent 且用户未限定目标，一次询问是否一起适配。用户目录单独确认。
2. 已有 Agent 项目用 `jue init --from claude --dry-run --yes` 预览收录，或用 `jue apply --from claude --adapter codex --dry-run` 预览直接转换。替换为实际来源和目标。发现目录标记后仍需核对内容。来源与目标共用 `AGENTS.md` 时，若预览提示写回冲突，保留原件，在独立项目中用团队预设适配目标。
3. 团队预设检查项目指令 `AGENTS.md`、`rules/`、`commands/`、`skills/`、`agents/`、`hooks/` 和 MCP 连接 `mcp.json`。核对 `servers` 下的服务名及所选服务的命令或地址。引用其他预设时核对源包 `package.json` 的 `ai.presets` 名称数组和依赖。核对打包文件、预设顺序、项目覆盖和获准的扩展。按实际目标运行 `jue apply --adapter claude --adapter codex --dry-run`。逐项报告原生路径、降级和缺项。删除、修改 Hook、增加工具连接或改变作用域需单独确认。凭据留在本机。多个目标共用文件时先联合预览，输出冲突就停下，保留原件并报告两个目标和路径。
4. 仅指定一个技能时，逐个核对目标。对 `codex`、`claude` 或 `grok` 运行 `jue apply --skill review --adapter codex --dry-run`，替换实际名称与目标。其他目标先停下，说明单项适配的范围。个人来源加 `--config "$HOME"`。提升为个人技能加 `--scope user`。冲突时保留两端并比较，禁止用整目录应用绕过冲突。
5. 获准后去掉 `--dry-run` 写入，再用 `--check` 核对生成文件。按请求在新会话核对规则、命令、技能附件或子 Agent。Hook 触发和 MCP 连通需授权后单独验证。未读回时明确标记。按相对路径比对原件、收录目录和目标的附件内容，含 SKILL.md 同级的脚本清单和归档。运行脚本前另查解释器与执行权限。
