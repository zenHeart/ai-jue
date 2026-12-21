# 本地开发指南

本文面向 ai-jue 的贡献者与二次开发者，覆盖环境搭建、构建测试、本地调试与发布验证。

## 环境搭建

```bash
git clone https://github.com/zenHeart/ai-jue.git
cd ai-jue
npm ci
npm run build
```

项目采用 npm workspaces 管理多包，关键包如下：

| 包 | 路径 | 说明 |
|---|---|---|
| `ai-jue` | `packages/ai-jue` | CLI 主包（`jue` 命令） |
| `ai-jue-core` | `packages/ai-jue-core` | 核心工具库（deepMerge、generateMarkdownFile 等） |
| `ai-jue-adapter-*` | `packages/ai-jue-adapter-*` | 适配器（Claude Code / Codex / Antigravity / OpenClaw / Hermes） |
| `jue-preset-base` | `packages/jue-preset-base` | 基础预设 |
| `jue-preset-internal` | `packages/jue-preset-internal` | 内部自举预设 |

## 构建

```bash
# 构建所有包（Turbo）
npm run build

# 构建单个包
npm run build -w ai-jue-core
npm run build -w ai-jue
```

> 修改 `ai-jue-core` 后需先构建 core，再构建依赖它的 `ai-jue` 和适配器包。

## 测试

```bash
# 运行全部测试
npm test

# 运行单个测试文件
npx vitest run packages/ai-jue/test/resolver-root-agents.test.ts

# watch 模式（修改代码自动重跑）
npx vitest --watch packages/ai-jue/test/resolver-root-agents.test.ts
```

测试分层约定：

- `*.test.ts` — 单元测试
- `*.integration.test.ts` — 集成测试（涉及真实 preset 加载）
- `*.snapshot.test.ts` — 快照测试（适配器能力矩阵）

## 在本仓使用 Jue

完成依赖安装和构建后，根目录 `jue.config.js` 加载私有工作区预设 `jue-preset-internal`，它继承 `jue-preset-base`。修改通用内容请编辑 base，本仓规则和开发技能请编辑 internal。

```bash
npm run bootstrap -- --dry-run
npm run bootstrap
npm run bootstrap -- --check
```

这组命令同时适配 Codex 和 Claude Code，Grok Build 直接读取共享技能。先确认预览中的变更，尤其是已存在的本地技能。只用一个 Agent 时可按[自举规范](packages/docs/specs/preset-internal.md)选择目标。根 `AGENTS.md` 是提交到 Git 的生成结果，随预设修改一并更新。其他 Agent 专用文件按需在本地生成。CI 用 `npm run smoke-apply` 在空目录中核对根指令与预设的一致性。在装有 Codex CLI 的 macOS 或 Linux 上运行 `npm run verify:bootstrap`，核对技能来源路径和本地请求中的规则及显式技能正文。

## 在外部项目中本地调试

修改代码后，若需在外部真实项目中验证效果，有两种方式。

### 方式 A：`npm link`（推荐日常开发）

```bash
# 1. 在 ai-jue 仓库中注册 link
cd /path/to/ai-jue
npm run build
npm link -w ai-jue-core
npm link -w ai-jue
npm link -w jue-preset-base

# 2. 在目标项目中使用 link 的包
cd /path/to/your-project
npm link ai-jue ai-jue-core jue-preset-base

# 3. 运行 jue apply 验证
npx jue apply --adapter codex --adapter claude
```

调试完成后解除 link：

```bash
cd /path/to/your-project
npm unlink ai-jue ai-jue-core jue-preset-base
npm install
```

### 方式 B：`npm pack`（验证发布前效果）

```bash
cd /path/to/ai-jue
npm run build
npm pack -w ai-jue-core
npm pack -w ai-jue
npm pack -w jue-preset-base

cd /path/to/your-project
npm install /path/to/ai-jue/ai-jue-core-*.tgz /path/to/ai-jue/ai-jue-*.tgz /path/to/ai-jue/jue-preset-base-*.tgz
```

### Node.js 断点调试

```bash
node --inspect-brk ./packages/ai-jue/dist/cli.js apply --all
```

在 Chrome (`chrome://inspect`) 或 VS Code 的 "Attach to Node Process" 中连接调试器，即可设置断点单步跟踪。

## 端到端验证

```bash
# smoke 测试：验证 base/internal 预设的 apply 端到端流程
npm run smoke-apply

# 在临时项目中安装当前源码打出的候选包，核对双语教程与 npm ci
node scripts/smoke-published-guides.js --candidate

# 包一致性检查
npm run check-consistency

# base 预设双语结构检查
npm run check-base-i18n

# 完整发布门禁
npm run release-gate
```

## 代码风格

- TypeScript，CommonJS 输出
- 2 空格缩进，分号结尾
- 共享逻辑放 `ai-jue-core`，适配器依赖 core
- 命令元数据写在 `prompt.md` 的 YAML frontmatter 中
- 预设嵌套依赖声明在 `package.json` 的 `"ai": { "presets": [...] }` 字段

## 常见开发场景

### 修改 preset 资产

1. 编辑 `packages/jue-preset-base/` 或 `packages/jue-preset-internal/` 中的文件
2. 运行 `npm run smoke-apply` 验证
3. 运行 `npx vitest run packages/ai-jue/test/preset-*.integration.test.ts` 回归

### 新增适配器能力

1. 在目标适配器包中按现行 Extension 合同（`defineExtension({ adapters: [{ id, capabilities, read, write, confirm }] })`，见 [`packages/docs/reference/extension-api.md`](packages/docs/reference/extension-api.md)）更新 `read` / `write` / `confirm` 与对应 `capabilities/*` 映射
2. 运行目标包的合同测试（`npx vitest run packages/ai-jue-adapter-<target>/test/`）与跨适配器测试（`npx vitest run packages/ai-jue/test/adapter-matrix.test.ts`）
3. 如涉及能力矩阵快照变更，更新对应的 snapshot 测试并运行 `npm test` 验证全量回归

### 修改核心逻辑（resolver / merge / preset 加载）

1. 修改 `packages/ai-jue/src/` 或 `packages/ai-jue-core/src/`
2. 先构建 core：`npm run build -w ai-jue-core`
3. 再构建 CLI：`npm run build -w ai-jue`
4. 运行相关测试：`npx vitest run packages/ai-jue/test/`
5. 运行 `npm run smoke-apply` 端到端验证

### 个人技能同步回归

使用 Node.js 22.12+。完成 `npm run build` 后，运行 `node scripts/smoke-personal-sync.js`。脚本用本地 Git 仓和两个临时用户目录验证发布、接收、重复执行、冲突保护和恢复。加 `--scale` 验证千项技能中的增量读取。加 `--timeout` 模拟 Git 卡住，约一分钟后核对诊断、旧版保留和重试。已安装 Claude Code 与 Codex 时，加 `--native` 验证新会话技能发现。实际模型调用还需单独验证附件返回值。

在 Windows 上检查定时任务时，先用隔离账号和测试仓完成首次接收。模拟 Git 拉取无响应，确认 60 秒后开始终止 Git 进程树，Windows 额外预留 60 秒执行清理。检查辅助进程已退出、`jue inspect --sync --diagnostics` 显示超时且旧版本仍可用。恢复仓库访问，检查下一次接收成功，再运行 `jue apply --sync --disconnect`，确认任务已移除。
