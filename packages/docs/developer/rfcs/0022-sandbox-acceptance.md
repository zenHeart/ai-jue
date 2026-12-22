# RFC-0022 · 哪些验收可以在 Linux 沙盒完成？

**Proposed** · [讨论 #58](https://github.com/zenHeart/ai-jue/issues/58) · [交付计划](../delivery-plan.md)

## 背景与建议

团队改了一条交接规则，想知道 Claude Code 和 Codex 会收到什么。维护者可以在空目录里检查生成文件。换电脑后，后台任务能否把最新附件送到用户目录、刚打开的 Agent 能否读到它，需要另一组证据。

建议保留 [GitHub Actions](https://github.com/zenHeart/ai-jue/blob/main/.github/workflows/ci.yml) 和隔离目录。先比较同一批 Linux 测试的成本，再决定是否增加沙盒。沿用 [Adapter 合同](../../architecture/adapter-standardization.md)和 [RFC-0010](./0010-shared-assets-and-runtime.md) 的资产边界。只改变测试环境的选择，用户项目、预设、CLI 和发布条件保持原样，无需迁移。

## 对照方案

2026-12-22 核对了 Cloudflare 的[沙盒文档](https://developers.cloudflare.com/sandbox/)、[容器生命周期](https://developers.cloudflare.com/containers/concepts/architecture/)和 [Computer 组件状态](https://github.com/cloudflare/computer/blob/main/packages/computer/README.md)。

| 方案 | 要回答的问题 | 限制 |
| --- | --- | --- |
| Actions 的 Linux 作业 | 同一个进程环境里的三个独立 HOME 能否稳定重放故障？ | 共用操作系统和文件系统 |
| Cloudflare Sandboxes | 在 Linux 容器运行相同命令能否减少等待或清理时间？ | 默认磁盘在休眠后重建。每轮须从空环境开始 |
| `@cloudflare/computer` | 有必须跨轮次保留的文件时，恢复工作区是否比重建划算？ | Workspace 和 SQLite 文件系统标为 Stable，ContainerBackend 标为 Experimental。恢复文件和后台进程存活分别取证 |

## 可复现的基线

在干净的 Linux 测试账户固定提交、锁文件摘要、Node 22、npm 和 Git 版本。按 CI 执行 `npm ci`、`npm run build`。两端使用相同缓存策略，分别计时。

```sh
npx --no-install vitest run packages/ai-jue-adapter-*/test packages/ai-jue/test/adapter-matrix.test.ts
node scripts/smoke-published-guides.js --candidate
node scripts/smoke-personal-sync.js --timeout --scale
```

1. 用已有 Adapter 测试和 `ai-jue-core/testkit` 核对各自声明的读写范围。用[团队预设](../../guide/creating-a-preset.md)检查指令、规则、命令、技能及附件、子 Agent、Hooks 和 MCP 的目标文件、降级与拒绝。核对预览无写入、应用后 `--check` 通过。占位服务只检查配置。
2. 对已发布版本另跑 `node scripts/smoke-published-guides.js`。保留各包的版本和摘要，检查干净安装、重复应用和跨目录发现。将 npm 与候选包分开统计。
3. 同步脚本用本地 Git 源和三个 HOME。检查随机附件更新、冲突保留、本地编辑、断线恢复及超时。脚本替换系统调度注册。三个独立容器是另一项实验，须先设计并批准仅交换合成资产的临时来源，逐个隔离用户目录、缓存和运行状态。
4. 若评估恢复，先写入随机文件并启动只记录本轮标记的短时进程。记录停止前后的实例标识、文件摘要、进程标记与时间。分别报告恢复的文件、自动重启的进程和连续运行的进程。证据不足时标记未知。

## 安全、验收和退出

只提供公开源码、公开依赖和合成数据。排除真实 HOME、认证文件、私人资产与会话。部署前单独确认资源清单、费用上限、到期时间和清理人。出错或超限即停，核对实例、存储和临时来源的回收记录。

- 逐轮记录命令、版本、排队、准备、执行、清理耗时、人工步骤、失败原因和实付费用。保留失败和重试。按相同输入比较成功率、端到端中位耗时和每次成功的总成本，费用未知时留空。
- 保留独立的[原生验收](../claude-code-execution.md)。分别记录文件、原生清单、模型读回。Windows 受限 Shell、macOS 交互会话、桌面菜单和[三台设备长期调度及六次调用](https://github.com/zenHeart/ai-jue/issues/62)仍由真实环境验收。
- 只有证据覆盖相同、清理可核验、成功率不降且耗时或成本达到预先约定的改善目标，才考虑引入沙盒。否则沿用 CI。回退时停止实验并回收测试资源。

## 待审问题

哪些故障需要独立容器或跨轮次恢复？首轮对照的样本量、预算上限和最小收益各是多少？批准实验设计与开通资源分开确认。
