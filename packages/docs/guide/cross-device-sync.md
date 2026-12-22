# 在第二台设备复用个人技能

本页的个人同步传递选定的技能和附件。要同步规则、命令、项目指令、子 Agent、Hooks 或 MCP 声明，请[组合团队预设](./creating-a-preset.md)，提交项目配置和依赖锁，再在每台设备[预览并应用](./local-preset-development.md)。权限和凭据留在设备上。

[安装后](./start-with-a-prompt.md)，在 Claude Code 用 `/jue`，在 Codex 用 `$jue`。

1. **设备 A** 上说“让 review 在我的所有项目里可用，列出要分享给私有仓的文件”。核对附件后确认发布。
2. **设备 B** 上说“从同一个私有仓接收 review，同名先比较”。检查提交和写入范围，确认后新开会话，请 review 读出清单中的标记。
3. **持续更新**时说“帮我在后台接收已发布的版本”。单独确认调度权限。在 A 修改并发布一个新标记，等待 B 自动接收，再开新会话验证。
4. **与同事分享**时，在 B [收录到项目](./user-scope-and-reuse.md#capture)，保留个人原件。

<details><summary>手动配置、同步和故障排查</summary>

Windows 上若终端能运行 Git，Jue 却提示找不到 Git，请在同一终端执行 `where.exe git` 和 `git --version`。确认 `PATH` 指向包含 `git.exe` 文件的目录。若只有 Agent 的受限 Shell 启动失败，请单独记录该工具的错误码。

使用[用户级安装器](./start-with-a-prompt.md)后对 `jue` 说“帮我接收另一台电脑的技能，先检查环境”。接收用 `jue init --sync-tools git --dry-run`，在 GitHub 建仓或发布用 `jue init --sync-tools github --dry-run`。确认后去掉 `--dry-run`，通过本机包管理器补齐工具。需要登录时执行 `gh auth login --web`。已用安装器的用户可跳过下文的全局 npm 安装。

在设备 A [把项目技能提升到用户目录](./user-scope-and-reuse.md)，选择要发布的技能。设备 B 绑定同一私有 Git 仓，在新会话里读回相同附件。需要让 B 的同事也能复用时，再[收录到项目](./user-scope-and-reuse.md#capture)。

## 个人技能同步

建议使用 Node.js 22.12+ 和 Git。每台设备运行 `npm install -g ai-jue`。收录技能或新建仓库时，一起安装所需 Adapter，例如 `npm install -g ai-jue ai-jue-adapter-claude`。新建仓库时，先用 `gh auth login` 登录，运行 `gh auth setup-git` 配置 Git，然后用下表的建仓命令替代绑定已有仓库的命令。Jue 会先在本地的 `main` 分支创建首次提交，再请求 GitHub 建立私有仓库。请确认 Git 已配置提交者姓名和邮箱。

在已安装 ai-jue 的终端运行以下命令。用你的私有资产仓地址替换示例地址。绑定只需一次，随后可从任意项目更新。首次预览会给出需要信任的提交号；核对仓库和版本后使用该提交号授权。后台只接收已发布版本，本机编辑由用户选择发布。

```sh
jue init --sync-repo https://github.com/OWNER/ASSETS.git --adapter claude
jue apply --sync --dry-run
jue apply --sync --trust-revision COMMIT --dry-run
jue apply --sync --trust-revision COMMIT
jue apply --sync
jue inspect --sync --diagnostics
```

安装本仓库的 VS Code 扩展后，在命令面板选择 **ai-jue: Manage Personal Skill Sync** 接入仓库、选择 Agent，之后点击状态栏 **AI-Jue** 更新。创建或发布私有仓使用已登录的 GitHub CLI，接收使用 Git 的本机凭据。现有 npm 资产仓应提交 `package-lock.json`，并声明对应的 Adapter 与 Preset。命令行创建新仓时，先在 CLI 所在环境安装所需 Adapter。

更新时若出现 **Local edits**，本机改动会保留。若出现 **Conflict**，点击 **Manage sync**，选择 **Compare and resolve** 比较两份内容，确认后再决定使用哪一份。其他无冲突的技能可以独立更新。

选择 **Use incoming** 并确认后，远端版本会替换所选技能的全部文件，包括附件。查看已更新的文件数和剩余冲突。再次选择 **Compare and resolve** 时，输入框会优先填入下一项冲突。

选择 **Publish local** 时，检查整个技能的变更摘要，包括附件和删除项。确认 **Publish** 后才会发布。

| 用户操作 | 命令 |
| --- | --- |
| 查看旧机的个人技能 | `jue init --from claude --scope user --dry-run` |
| 收录选中的技能到当前资产仓 | `jue init --from claude --scope user --skill review` |
| 用选中的旧机技能创建并发布私有仓 | `jue init --create-private OWNER/ASSETS --adapter claude --from claude --skill review` |
| 发布本机修改 | `jue apply --sync --publish claude/review --dry-run`，核对后去掉 `--dry-run` |
| 查看冲突文件 | `jue apply --sync --compare claude/review`。首次接收或可执行内容变更时，按提示审阅提交并追加 `--trust-revision COMMIT`。 |
| 采用仓库版本 | `jue apply --sync --accept-remote claude/review --trust-revision COMMIT` |
| 保留本机或手工合并 | 编辑本机文件，使用 `--publish claude/review --trust-revision COMMIT` 发布审阅结果 |
| 自动接收 | `jue apply --sync --automatic on`，停用时使用 `off` |
| 查看历史并恢复一个技能 | `jue inspect --sync --history`，再运行 `jue apply --sync --restore claude/review --revision COMMIT` |
| 撤销本机上一次写入 | 关闭自动接收，再运行 `jue apply --sync --undo` |
| 退出本设备 | `jue apply --sync --disconnect`，已安装技能保留 |

看到 `Git excluded` 时，Jue 已在创建远端仓库或发布提交前停止。检查资产仓和技能目录中的 `.gitignore`，以及 Git 的全局忽略规则。保留私有文件的排除规则。只将确认可分享的附件放到允许的路径，更新正文中的引用，再预览。

从历史列表复制完整的 `revision`。选择包含该技能 `SKILL.md` 的提交，先加 `--dry-run` 核对附件和变更范围。确认后去掉 `--dry-run`，将该技能的历史版本发布为一次新提交。

个人同步支持 Claude Code、Codex、Grok Build 的用户技能及附件。Codex 和 Grok Build 共用一份技能，绑定其中一个即可。比较和处理冲突时共享目录使用 `codex/名称`。绑定时可重复使用 `--adapter` 和 `--skill` 选择本机范围。配置、脚本和依赖变化需要审阅新提交。后台在用户登录期间每 15 分钟检查启用自动接收时绑定的用户目录，离线期间继续使用已安装版本。诊断中的 `version` 表示本机已应用的 Git 提交，`pending` 列出本机编辑；Agent 的实际加载在新会话验证。

首次预览在请求信任时停止。审阅仓库配置和依赖后，把 `COMMIT` 换成完整提交号。带授权的预览会执行仓库配置并列出计划写入的文件。发布前检查整个技能目录及附件。发布后在发送端和接收端分别运行 `jue apply --sync`。

- **项目晋升到用户**。在已有配置的项目运行 `jue apply --skill review --adapter claude --scope user --dry-run`，核对全部写入和删除项，再去掉 `--dry-run` 应用。选择用户技能发布后，另一台设备即可接收。
- **用户技能落到项目**。在目标项目运行 `jue init --from claude --scope user --skill review --dry-run`，核对冲突后去掉 `--dry-run` 收录。再用 `jue apply --skill review --adapter claude --scope project --dry-run` 预览，确认后应用。用户副本保留。
- **去重与合并**。内容一致的文件保持不变。同一技能两端都有改动时，先比较差异，再手工合并并发布。采用远端版本会替换整个选中技能。
- **离线查看历史**。用 `jue inspect --sync --history` 查看绑定分支上次成功拉取的记录。列表中的最新提交可能还有本地冲突待解决。恢复历史版本需要重新连接仓库。
- **后台接收**。普通技能 Markdown 和 Markdown 引用文件可自动接收，其他变化需审阅提交。首次克隆最多等待 5 分钟，后续拉取或推送最多等待 60 秒，超时后开始终止进程，清理耗时取决于系统负载。拉取失败时保留已安装内容。用 `jue inspect --sync --diagnostics` 查看 `status` 和 `lastApplied`，检查 Git 能否免交互访问仓库，然后手动重试或等待下一轮。移动 CLI 后，关闭再开启自动更新以刷新路径。

每次启用都绑定当前账户、运行目录和本次调度。任务与手动更新共用本机写入锁。注册期间到达的任务会短暂等待；停用或重新启用后，旧任务失效。

调度器先核对操作系统账户，再使用启用时选定的用户目录和运行目录。即使登录 Shell 和调度器的环境不同，也只在该绑定内接收。

</details>

## 保留本机工作

版本没有变化且没有待处理项时跳过技能正文。主动诊断可查本机修改。冲突留到下一轮，其他独立更新继续。远端删除技能时保留本机副本并解除该项管理。团队项目换机参阅[冻结重建](../reference/cli/capability.md)。
