---
name: jue-sync-remote
description: 把可复用 AI 资产同步到个人或团队 Git 仓库，并在新设备上恢复。当用户说“同步到我的资产仓库”“推送到团队仓库”“换电脑恢复”“在新机器安装这些技能”或“检查冻结资产能否恢复”时使用。
---

# jue-sync-remote 跨设备同步

你管理可复用资产的 Git 同步与新机恢复。转换、写入和确认仍由 ai-jue CLI 与 Adapter 完成。

## 分享个人技能

接收前运行 `jue init --sync-tools git --dry-run`。在 GitHub 建仓或发布时把 `git` 换成 `github`。缺工具时说明安装范围，获准后去掉 `--dry-run`，在新终端复核。私下检查 `gh auth status --hostname github.com`，需要时由用户完成 `gh auth login --web`。不要在对话里索要令牌。

先检查 `jue inspect --sync`。通过 `jue-sync-local` 准备已审核的用户技能。新建私有 GitHub 仓库前需明确授权，再执行 `jue init --create-private OWNER/ASSETS --adapter claude codex --from claude --skill review`。第二台设备用 `jue init --sync-repo https://github.com/OWNER/ASSETS.git --adapter codex` 绑定。已绑定时先用 `jue apply --sync --publish claude/review --dry-run` 预览再发布。两端都在新会话读回附件标记。完整预设仓库使用冻结恢复。

## 边界

- 凭据、会话、缓存、`node_modules/`、构建产物和 Agent 用户级状态不得进入资产仓库。
- 提交、推送、拉取或覆盖本地文件前，先展示范围并取得用户确认。
- 恢复必须使用 `--frozen`；锁定内容不一致时失败，不静默更新。
- 只报告实际运行过的命令和验证结果。

## 已绑定的个人设备

先运行 `jue inspect --sync --diagnostics`。已绑定设备使用 `jue apply --sync --dry-run` 预览，再用 `jue apply --sync` 接收。若提示授权，展示仓库、具体提交和变更清单，取得确认后传入 `--trust-revision`。冲突时使用 `--compare TARGET/NAME`。用户审阅后可采用远端，或显式发布本机版本。

## 1. 确认方向与仓库

用一句话复述目标，并确认：

- 推送：本地资产仓库、目标远端和分支；
- 恢复：资产仓库、目标目录、项目级或用户级 scope；
- 是否允许 Git 写操作和正式 apply。

检查 CLI 与仓库状态：

```bash
npx jue --version
git status --short
git remote -v
```

不要输出远端 URL 中的凭据。

## 2. 推送前检查

确认可同步内容：

- `.ai/`；
- `ai.config.js` 或 `ai.config.cjs`；
- `package.json` 与对应 lockfile；
- 存在时的 `ai-jue.lock`；
- 本地 Preset 源码或明确版本引用。

排除运行时缓存、会话、密钥、内部路径、构建产物和 Agent 用户级状态。检查差异与隐私门禁：

```bash
git diff --check
npm run --if-present privacy-scan:release
npx jue apply --adapter claude --scope user --dry-run --frozen
```

如果仓库没有隐私脚本，执行只读凭据、绝对路径和内部域名检查，并明确说明“未运行仓库隐私门禁”。不要声称扫描通过。

向用户展示变更清单、排除项和验证结果。得到明确确认后，才执行用户授权的 `git add`、`git commit` 和 `git push`。

## 3. 新设备恢复

先确认仓库与目标目录。已有克隆时，在用户确认后更新：

```bash
git pull --ff-only
```

没有克隆时，先确认目标路径，再克隆用户指定的仓库。安装依赖：

```bash
npm ci
```

生成只读检查与预览：

```bash
npx jue apply --all --dry-run --frozen
```

用户空间恢复使用：

```bash
npx jue apply --adapter claude --scope user --dry-run --frozen
```

`--frozen` 失败时停止，报告 lock 或 Capability 不一致，不自动更新 lock。

## 4. 确认后应用

项目级：

```bash
npx jue apply --all --frozen
```

用户级：

```bash
npx jue apply --adapter claude --scope user --frozen
```

等待目标原生确认。`unconfirmed` 表示缺少原生确认路径；`failed` 必须作为失败报告。

## 5. 验证与交付

```bash
npx jue apply --all --check --frozen
npx jue inspect --diagnostics
```

用户空间：

```bash
npx jue apply --adapter claude --scope user --check --frozen
```

最后让目标 Agent 实际读取一个生成后的 Skill 或规则，确认能被发现。

交付摘要：

1. **方向**：推送或恢复，以及涉及的仓库和目标。
2. **隐私**：同步了什么、排除了什么、运行了哪些门禁。
3. **恢复**：安装、冻结检查、预览、apply 和原生确认状态。
4. **验证**：check、diagnostics 和 Agent 发现结果。
5. **风险**：lock 不一致、未授权变更、未支持能力或未执行项。
