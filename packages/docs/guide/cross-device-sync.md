# 在第二台设备复用个人技能

使用[用户级安装器](./start-with-a-prompt.md)后对 `ai-jue` 说“帮我接收另一台电脑的技能，先检查环境”。接收用 `jue init --sync-tools git --dry-run`，在 GitHub 建仓或发布用 `jue init --sync-tools github --dry-run`。确认后去掉 `--dry-run`，通过本机包管理器补齐工具。需要登录时执行 `gh auth login --web`。已用安装器的用户可跳过下文的全局 npm 安装。

在设备 A [把项目技能提升到用户目录](./user-scope-and-reuse.md)，选择要发布的技能。设备 B 绑定同一私有 Git 仓，在新会话里读回相同附件。需要让 B 的同事也能复用时，再[收录到项目](./user-scope-and-reuse.md#capture)。

## 个人技能同步

建议使用 Node.js 22.12+ 和 Git。每台设备运行 `npm install -g ai-jue`。收录技能或新建仓库时，一起安装所需 Adapter，例如 `npm install -g ai-jue ai-jue-adapter-claude`。新建仓库时，先用 `gh auth login` 登录，运行 `gh auth setup-git` 配置 Git，然后用下表的建仓命令替代绑定已有仓库的命令。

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

个人同步支持 Claude Code 和 Codex 用户级 Skills，包括附件。绑定时可重复使用 `--adapter` 和 `--skill` 选择本机范围。配置、脚本和依赖变化需要审阅新提交。后台在用户登录期间每 15 分钟检查启用自动接收时绑定的用户目录，离线期间继续使用已安装版本。诊断中的 `version` 表示本机已应用的 Git 提交，`pending` 列出本机编辑；Agent 的实际加载在新会话验证。

首次预览在请求信任时停止。审阅仓库配置和依赖后，把 `COMMIT` 换成完整提交号。带授权的预览会执行仓库配置并列出计划写入的文件。发布前检查整个技能目录及附件。发布后在发送端和接收端分别运行 `jue apply --sync`。

- **项目晋升到用户**。在已有配置的项目运行 `jue apply --skill review --adapter claude --scope user --dry-run`，核对全部写入和删除项，再去掉 `--dry-run` 应用。选择用户技能发布后，另一台设备即可接收。
- **用户技能落到项目**。在目标项目运行 `jue init --from claude --scope user --skill review --dry-run`，核对冲突后去掉 `--dry-run` 收录。再用 `jue apply --skill review --adapter claude --scope project --dry-run` 预览，确认后应用。用户副本保留。
- **去重与合并**。内容一致的文件保持不变。同一技能两端都有改动时，先比较差异，再手工合并并发布。采用远端版本会替换整个选中技能。
- **后台接收**。普通技能 Markdown 和 Markdown 引用文件可自动接收，其他变化需审阅提交。Git 传输超过 60 秒时开始终止进程，清理耗时取决于系统负载。拉取失败时保留已安装内容。用 `jue inspect --sync --diagnostics` 查看 `status` 和 `lastApplied`，检查 Git 能否免交互访问仓库，然后手动重试或等待下一轮。移动 CLI 后，关闭再开启自动更新以刷新路径。

## 连同配置和预设一起恢复

需要恢复完整项目时，按下列步骤从受信任的仓库重建。先检查本地预设路径在新设备是否可解析。

### 1. 建立个人资产仓库

至少纳入这些文件：

- `ai.config.js`；
- `.ai/`；
- `package.json` 与对应 lockfile；
- 存在时的 `ai-jue.lock`；
- 本地 Preset 源码或明确版本引用。

排除 `node_modules/`、构建产物、缓存、会话、密钥、内部路径和 Agent 用户级状态。
MCP 凭据使用运行时环境注入，不写入资产仓库。

### 2. 推送前检查

在资产仓库中运行：

```bash
git status --short
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --adapter claude --scope user --dry-run --frozen
```

如果仓库没有隐私脚本，执行只读凭据、绝对路径和内部域名检查，并明确说明未运行
仓库隐私门禁。向用户展示变更、排除项和验证结果，得到确认后才提交或推送。

### 3. 在新设备恢复

先确认仓库和目标目录。已有克隆时，在用户确认后更新：

```bash
git pull --ff-only
```

没有克隆时，先确认目标路径，再克隆用户指定的仓库。安装依赖：

```bash
npm ci
```

先做冻结检查和预览：

```bash
npx jue apply --all --dry-run --frozen
```

`--frozen` 失败时停止，报告 lock 或 Capability 不一致，不自动更新 lock。

### 4. 应用到项目或用户空间

项目级：

```bash
npx jue apply --all --frozen
```

用户级：

```bash
npx jue apply --adapter claude --scope user --dry-run --frozen
npx jue apply --adapter claude --scope user --frozen
```

等待目标原生确认。`unconfirmed` 表示缺少原生确认路径；`failed` 必须作为失败报告。

### 5. 验证

```bash
npx jue apply --all --check --frozen
```

用户空间：

```bash
npx jue apply --adapter claude --scope user --check --frozen
```

最后让目标 Agent 实际读取一个生成后的 Skill 或规则，确认能被发现。
