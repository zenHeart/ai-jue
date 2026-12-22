# jue-preset-internal 规范

> 状态：Draft
> 版本：1.0.0

## 1. 定位与边界

`jue-preset-internal` 只服务 ai-jue 仓库治理、自举、发布纪律和架构约束。
通用工程能力必须回到 `jue-preset-base`。

## 2. 最小目录

```text
jue-preset-internal/
├── AGENTS.md
├── commands/   # 按需
├── rules/      # 按需
├── skills/     # 按需
├── hooks/      # 按需
└── tools/      # 目标私有逃生舱
```

Command 元数据写入 `commands/*/prompt.md` frontmatter。

## 3. 自举 Runbook

根目录 `jue.config.js` 通过 `presets: ["internal"]` 选择工作区内的私有预设。它组合基础预设，再叠加本仓规则和技能。修改预设来源后，在仓库根目录运行本地构建的 CLI。

```bash
npm ci
npm run build
npm run bootstrap -- --dry-run
```

核对预览后执行 `npm run bootstrap`，再用 `npm run bootstrap -- --check` 确认无差异。只使用一个 Agent 时可指定 `npx jue apply --adapter codex`，同样先预览再检查。

根目录生成的 `AGENTS.md` 随仓库提交，供首次克隆时直接读取。各 Agent 专用产物保留在本地。`npm run smoke-apply` 在隔离目录重新生成根指令，核对提交版本和二次执行结果。

macOS 或 Linux 已有 Codex CLI 时，运行 `npm run verify:bootstrap` 在临时用户目录检查生成的项目。探针核对 Codex 技能清单和 CLI 发往本地测试端点的指令。真实模型调用单独记录。开发 Adapter 时调用 `$adapter-creator`，仓库治理检查调用 `$jue-command-repo-governance`。Claude Code 使用 `/repo-governance`。

更新预设或切换分支后，先用 `npm run bootstrap -- --check` 检查当前工作区。已有项目级 `jue` 入口时，原生验证会比较本机 Codex 入口及其附件与隔离生成结果。若有差异，先用 `npx jue apply --adapter codex --dry-run` 核对改动，保留手工修改。

新增 Adapter 发版前，对照 `scripts/smoke-published-guides.js` 的安装清单与 `release-note.md`。对批次外的每个必需包，在空白环境执行 `npm view <包名>@<版本> version --registry=https://registry.npmjs.org`。新包单独安排经授权的首次发布，核对 [Trusted Publisher](https://docs.npmjs.com/trusted-publishers/)（2026-12-21 核对）。从空目录安装指定版本成功后，再将它纳入共享发布验收。

## 4. 演进策略

- internal 保持仓库专用且最小。
- 每项新增规则说明治理价值。
- internal 直接采用公共 Architecture/Specification 语义。
