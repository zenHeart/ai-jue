# 换机与分享

1. 先区分团队项目和个人技能。团队提交根 AGENTS.md、.agents 下的原创资产、jue.config.js 和 npm 依赖与锁。排除生成副本、运行目录、凭据、绝对路径与会话。新设备核验仓库和配置后运行 `npm ci --ignore-scripts`，按目标先预览 `jue apply --adapter codex --dry-run --frozen`，获准写入后用 `--check` 核对。
2. 个人先运行 `jue inspect --sync --diagnostics`。用 `jue init --sync-tools git --dry-run` 检查依赖，GitHub 建仓时把 git 换成 github。说明安装范围，获准后去掉预览参数。由用户完成网页登录，禁止在对话里传递令牌。
3. 向用户展示选定的技能与附件。获准后用 `jue init --create-private OWNER/ASSETS --adapter claude codex --from claude --skill review` 建私有仓，按实际目标替换参数。其他设备用 `jue init --sync-repo https://github.com/OWNER/ASSETS.git --adapter codex` 绑定。已有绑定时用 `jue apply --sync --publish claude/review --dry-run` 预览，确认后发布。遇到 `Git excluded` 时停止，核对仓库、技能和全局忽略规则。保留私有文件的排除规则，确认分享范围后重新预览。
4. 先 `jue apply --sync --dry-run`。首次或执行权限变化时展示具体提交，确认后追加 `--trust-revision SHA`，再次预览，获准后去掉 `--dry-run`。同名冲突用 `jue apply --sync --compare claude/review`。展示正文、元数据、附件差异，优先保留两份。仅在明确同意采用远端后使用 `--accept-remote claude/review --trust-revision SHA`。远端删除默认保留本机副本。
5. 单独获准后启用 `jue apply --sync --automatic on`。停用时换成 off。以新会话的实际附件读回为准，分别报告发布、接收与调用的结果。
