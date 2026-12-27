# 实现状态

## Jue 3.2 {#jue-v3}

3.2.8 候选验证目标为 `ai-jue@3.2.8` 与 `ai-jue-core@3.2.8`；3.2.7 为历史升级基线，正式发布证据另行核验。用 `asset-lifecycle.test.ts` 核对旧技能副本提示与直接转换的来源归属。核对扩展能力在空计划、值不一致和写入后读回失败时的检查及回滚结果。原生调用结果单独记录。

[RFC-0010](./rfcs/0010-shared-assets-and-runtime.md) 规定当前发布线的资产归属和运行边界。使用独立目录和同步来源，按[项目配置](../reference/project-config.md)建立来源与授权，并保留原始数据用于回退。

| 用户动作 | 实现与证据 |
| --- | --- |
| 发现与收录 | `jue inspect --assets` 读取名称与位置，`jue init --from` 收录选定资产。见 `contextual-assets.test.ts` |
| 组合与复用 | `jue apply` 按配置、预设和目录合并。平铺技能目录校验本机基线。见 `resolver.ts`、`ownership.ts`、`scripts/smoke-apply.js` |
| 冻结重建 | Git 输入、npm 声明和原生锁、归档摘要。见 `frozen.ts` 和 `capability-resolver.test.ts` |
| 个人同步 | `scripts/smoke-personal-sync.js` 使用本地 Git 和三个隔离用户目录验证发布、冲突和离线恢复。实际设备调度和 Agent 调用需单独验收 |

## 资产改名与恢复

3.2.7 支持[按资产解除登记](../guide/local-preset-development.md#detach)，由 `adapter-matrix.test.ts` 核对[能力支持矩阵](../agents/index.md#matrix)。

3.2.6 支持映射文件与 JSON 字段的[确认退役及恢复](../reference/cli/workflow.md#output-moves)。用 `defineOutputLifecycleSuite` 验证已安装的 CLI。

3.2.5 增加共享技能的使用者登记、平铺 Markdown 保留与 JSON 字段归属检查。支持专用技能目录的确认退役与恢复。联合计划检查要求保持原样的整文件及 Markdown 管理区。见[归属核验](../reference/cli/workflow.md#copy-ownership)。

CLI 3.2.3 单独提示[保留的技能目录](../guide/local-preset-development.md#retained-skills)。`asset-lifecycle.test.ts` 覆盖别名切换、提供方更换和本地文件修改。`user-scope.test.ts` 覆盖 Antigravity 项目与用户目录。来源缺少已纳管附件时仍会阻止更新。

2026-12-23 使用 Agy CLI 1.6.2 时，两次插件构建都通过严格校验。复用输出目录安装后能看到新旧名称，使用新空目录安装后只有新名称。[插件清单和桌面菜单需分别核对](../agents/antigravity.md)。桌面发现仍待验证。

## 候选包验证范围

[交付计划](delivery-plan.md)中的 `--candidate` 从当前源码打包，覆盖基础预设、选择性收录、合并、附件刷新和冻结重建。安装器用已有 Node 和本地候选包核对重复安装及跨目录入口。缺少运行时的自动安装需在空环境单独验收。

同步测试的 `--scale` 在 Codex 的 1,000 项技能中纳管 100 项。无变化时，目标技能正文和附件读取为零。修改一个附件后，仅访问对应的 Codex 与 Claude 技能。这里统计目标文件访问，Git 和依赖检查另计。`--native` 核对新进程中的技能发现，模型调用另行记录。

调度回归替换操作系统的注册调用，实际启动接收进程。它检查锁竞争、两个目标的随机附件读回和过期任务拒绝。三种系统注册失败时的清理由 `personal-sync-schedule.test.ts` 模拟验证。

2026-12-15 在 Windows、macOS 和 Linux 的隔离用户目录验证了五个 3.0.0 候选包。各端预置 Node.js、候选依赖和新建的设备密钥。macOS 安装依赖时省略了可选包。Windows 使用原生 PowerShell 的 `-SessionOnly`。每端分别为 Codex 和 Claude Code 安装两轮，核对技能名、每个目标的六份参考文件、跨目录版本与资产发现。三端临时目录均已清理。此项覆盖安装器和 CLI，受限只读工具、线上提示词、真实后台接收和模型调用单独验收。

## 可扩展性审查

通过 [Extension API](../reference/extension-api.md) 声明 Adapter 及其发现位置。独立验证包解析、目标写入、客户端发现和新会话读回。

## 候选包设备验证

2026-12-25 在 Windows、macOS 和 Linux 上各运行两次 3.2.2 清单探针。Codex 0.179.0 和 Claude Code 2.1.353 每次都找到合成用户技能，两份磁盘附件均匹配。Windows 分三批各执行八次固定输出命令。`cmd.exe` 在普通终端和 Codex 沙箱内均通过 24/24。`powershell.exe` 在普通终端通过 24/24，在 Codex 沙箱内通过 0/24，全部返回 `0xC0000142`。另各抽查一次 `pwsh.exe` 固定输出和 `node.exe --version`，两者在普通终端成功，在沙箱内均返回相同错误。复现命令未执行 Jue。依赖此沙箱启动 Node 的流程仍待验收。实际调用进度见 [Windows 验收](https://github.com/zenHeart/ai-jue/issues/60)与 [macOS 验收](https://github.com/zenHeart/ai-jue/issues/61)。

VS Code 1.151.1 在隔离开发宿主加载私有扩展 0.0.15。取消设置后设备仍未绑定。绑定后首次更新到达两个目标，再次更新时发生冲突，Claude 保留本地副本，Codex 收到新版本。2026-12-25 在仅信任临时样本目录的配置中，从[命令面板](https://github.com/zenHeart/ai-jue/issues/64)运行 Initialize 后，Check 返回 3，提示仍有变更待写入。Apply 后 Check 返回 0。再次 Apply 并重新打开工作区后，Check 仍返回 0。未受信任的对照工作区没有启动任务或写入文件。

## 待验收

按[路线图](./roadmap.md)分别核对[三端定时接收与六次新会话调用](https://github.com/zenHeart/ai-jue/issues/62)和 [Grok Build 2.x 交互菜单](https://github.com/zenHeart/ai-jue/issues/63)。定时接收要比对提交和两份附件。每次调用还要核对技能调用事件、读取的附件路径及逐字结果。

2026-12-23 已从 npm registry 核对 `ai-jue@3.2.1`、`ai-jue-core@3.2.0`、`jue-preset-base@3.2.0` 和六个 Adapter 的正式版本、压缩包地址及 SLSA provenance 元数据。三机调度和模型调用不由这项包发布证据代替。
