# Delivery Plan

以[实现状态](implementation-status.md)区分本地测试和发布证据。每项都从独立用户目录和合成资产开始，记录包版本、输入、预期与实测。

## 两条等价性合同

对 Canonical fixture `C`：

```text
normalize(read(write(C))) = normalize(C)
```

对目标 Agent 原生 fixture `N`：

```text
normalize(read(write(read(N)))) = normalize(read(N))
```

比较 Canonical 语义、来源和可移植状态，不要求目标原生文件字节相同。目标中未由
Jue 托管的合法字段必须保留，但不得进入跨 Agent 比较。

## 运行时可用合同

逻辑等价不等于目标 Agent 真实可用：

1. Agent 提供 headless 模式时，必须通过 headless 原生读取或执行生成的能力；
2. 没有 headless 时，必须使用官方 parser、validate、list、inspect、doctor 或真实
   读取路径确认，并同时通过上述正反转换等价；
3. Plugin、Bundle 等聚合 Artifact 必须通过目标官方安装/加载、inventory 和至少
   一项所含能力的真实发现或调用；
4. 仅检查文件存在、快照匹配或单测全绿不能作为运行时完成证据。

## Fixture 最小全量原则

每个 Agent 先通过当前官方文档、CLI help/schema 和必要的本地只读探测形成能力
清单，再构造最小 fixture：

- 每种受支持 Canonical Capability 至少一个正向样本；
- 每种目标原生但不可移植的字段至少一个保留样本；
- 每种聚合 Artifact kind 至少一个最小可加载样本；
- 空值、冲突、非法路径、敏感引用和不支持语义各有失败样本；
- 多个字段能由一个 fixture 覆盖时合并，避免按字段机械复制目录；
- fixture 只包含中性、低敏、确定性内容，可在离线临时目录重复。

“全量”指覆盖目标已核验能力表面和边界，不代表复制大型真实资产库。

## 候选包回归

已有依赖且已构建时，先在仓库根离线复核来源读取和首次收录。用空白项目对照空来源、单个 `CLAUDE.md` 和已有不同 `AGENTS.md` 三种情况。

```bash
node node_modules/vitest/vitest.mjs run packages/ai-jue/test/contextual-assets.test.ts packages/ai-jue-adapter-claude/test/read.test.ts -t 'explicit whole-project sources|Claude Code Adapter read'
```

对照 `release-note.md` 与改动涉及的运行时包。若修复同时依赖 CLI 和 Claude 适配器，核对两个包的发布版本、基础预设的最低依赖版本、编辑器扩展的固定版本和锁文件。用候选包和正式包分别验证原文确实到达目标。

在仓库根运行以下命令。在候选包测试的 `Candidate archives` 输出中查看本次打包的工作区。脚本在临时项目安装这些归档，再执行 `npm ci`。核对每个包都有一行 `Verified 包名@版本`。两种语言的教程必须包含相同的操作。同步测试使用本地 Git 和三个独立用户目录。第一个发布新附件，第二个保留冲突的本地编辑，第三个在获取失败后重新接收。恢复后核对两个目标目录的附件。下方参数还会验证超时恢复和读取范围。

临时项目中的在线安装和 `npm ci` 各有 120 秒时限。超时会终止该步骤并使门禁失败。检查 npm registry 的连通性后，重新运行完整门禁。

```bash
npm ci
npm run build
npm test
npm run smoke-apply
node scripts/smoke-published-guides.js --candidate
node scripts/smoke-personal-sync.js --timeout --scale
npm run docs:build
```

在已有账户运行 `node scripts/smoke-personal-sync.js --native`，单独记录原生清单结果。常规 CI 的 `--timeout --scale` 验证超时恢复和读取范围。实际模型调用还需核对附件标记，见[原生验收手册](claude-code-execution.md)。

## 正式包与三机验收

发布前，工作流先核对整批包的本地版本和 npm 安装元数据。跳过已发布的版本。若查询失败或元数据异常，先修复查询再重试。部分包已上传时，先核准 npm 上可见的版本和来源证明。

Pages 与发布工作流并行启动。Pages 为发布前检查和 npm 传播合计预留约 20 分钟，发布后的独立验证等待约 10 分钟。每个版本都要出现在安装元数据中，且对应的压缩包可下载。若 Pages 等待超时，保留现有站点。核对待部署提交和安装包后，仅重跑失败的任务。

1. 发布工作流完成上传后，独立任务用 `node scripts/smoke-published-guides.js` 按各工作区的 `package.json` 版本从 npm 安装。对照 `Registry packages` 清单检查每个包的 `Verified` 记录，再确认双语教程操作通过。失败时先检查包可见性与日志，重跑验证任务。另行核对摘要和来源证明。
2. 在 macOS、Windows、Linux 的隔离目录按首页提示安装两次，换目录发现技能。Windows 分别记录原生 Shell 和受限工具的结果。
3. 从项目晋升一项技能到个人空间。仅发布获授权的资产，另一台设备接收后再收录到项目。验证同名、附件差异和本地编辑。
4. 启用三端原生调度，发布带随机标记的新附件。只等后台接收。分别用 Codex 和 Claude Code 新会话调用，六个返回值逐字匹配。
5. 停用并核对调度，检查未发布修改。还原入口及环境，清理本轮临时授权和测试资源，保留脱敏结果。

## 共享消费者的文件验证

在 Adapter 往返和单项退役测试之外，用 `ai-jue-core/testkit` 的 `defineSharedConsumerSuite` 验证两个项目级 Adapter 共用同一技能目录或同一具名 MCP 服务。传入已构建的 CLI、两个扩展的绝对路径、Adapter 标识和目标及邻项的相对路径。固定样本为 `team.v1` 与邻项 `team.v2`。

运行 `node node_modules/vitest/vitest.mjs run packages/ai-jue/test/asset-lifecycle.test.ts -t "shared consumer"`。联合登记后单方更新必须失败。预览、检查和拒绝不得改写目标。确认解除后只允许剩余方更新选中项，邻项仍受保护。重新联合登记必须使旧确认失效。具名服务须传入其 JSON 容器的键路径 `serviceKeys`，并比较除选中项之外的完整 JSON 语义；邻项即使保留原标记，其他字段被修改也必须失败。技能邻项按文件字节比较。另用独立临时项目验证同一确认不能跨来源、跨作用域使用，已解除的消费者不能移除最后一个消费者。拒绝与只读检查前后比较整个合成目录（含运行记录）的摘要，避免在断言中展示文件正文。此检查不证明原生加载或退役权限。

共享资产解除登记不授予退役权限。独立样本在联合登记和确认解除之后分别从配置省略选中项，验证退役预览被拒绝，且文件、邻项和运行记录保持原样。目录摘要同时比较文件及目录的权限位；仅在支持 POSIX 权限位的环境执行 chmod 回归。摘要是持久状态证据，不替代故障注入的事务回滚测试。

解除事务的故障注入在 CLI 资产生命周期用例中分别使用真实联合登记的共享技能与具名服务。确认后先实际写入签名记录，再注入一次写入失败，要求操作失败、完整合成目录摘要恢复、原确认仍可重试；成功后验证目标文件不变、仅指定消费者解除登记，重复检查无变化。复用 testkit 的 `sharedFixtureDigest`，不以预检失败代替回滚。

## 能力矩阵的操作证据

`npm run generate:matrix` 在隔离项目执行真实应用与检查，按 Adapter 声明、目标文件中的示例标记和操作结果分别生成两个语言的矩阵。写入列的“已观察”仅表示匹配文件出现；降级且未产生匹配文件记为“省略”，不支持的写入在拒绝及显式跳过验证后记为“不适用”。读取、往返、退役、恢复和原生消费需要各自的实测证据；在接入相应结果前标为“未验证”，不能由支持声明或写入结果推断。矩阵合同测试同时执行纯渲染负例，并重新生成、比较两个语言的受管区域，差异使 CI 失败。

读取与往返的报告必须来自本次真实等价性测试。用字面量匹配完整断言标题的末尾，包含括号等正则元字符；验证 project/workspace 样本均被选中，未选中的 plugin、原生确认及幂等测试不进入该报告。跳过、缺失或重复的必需结果仍使生成失败。

退役与恢复证据来自本次 `output-lifecycle.test.ts` 的七个 `defineOutputLifecycleSuite` 样本。Claude Code 覆盖命令、具名 MCP 服务、子 Agent、规则和 Hook；WorkBuddy 覆盖命令与具名 MCP 服务。按精确文件和完整断言标题校验，CLI 别名映射到 Adapter ID；任一必需结果失败、跳过、缺失或重复均阻止生成。仅对这些样本标记退役与恢复，不推断其他 Adapter、共享资产退役权限或原生消费。保留既有断言与超时。

WorkBuddy 复用 `defineAdapterContractSuite` 的默认 project 合同，使用独立的 Canonical 输入与只读原生样本，覆盖项目指令、带引用附件和调用限制的 Skill、具名 MCP 服务，以及二次写入零差异和未托管 MCP 邻项保留。运行 `npx vitest run packages/ai-jue-adapter-workbuddy/test/contract.test.ts`，再运行矩阵一致性检查；只有本次两条等价性断言均通过才生成读取和往返样本证据。其他能力由既有转换测试覆盖，原生消费仍未验证。

## CI 子进程与并发验证

Linux CI 在同一个隔离 TMPDIR 内先执行除 `adapter-matrix.test.ts` 外的完整测试，再单独运行该文件（包含真实矩阵重新生成与双语漂移断言），并在两次运行后核对外层 Git 工作树。两个分区都必须成功，保留所有既有断言和超时；本地 `npm test` 仍覆盖全部文件。单独记录两个分区的耗时，避免把同一矩阵重复运行计为额外覆盖。基线 2026-12-27、候选 `9f397e5`：并发矩阵 44.472 秒，独立矩阵 31.925 秒；这只证明观测耗时和重复执行，不证明历史超时根因。用后续 CI 核对总文件数、用例数、跳过项、外层目录保护和两分区实际耗时；失败不得重试掩盖或放宽预算。

候选 `a0ecbda` 的三平台 CI 成功：其余测试 104 文件、1213 通过、4 跳过（墙钟 97.791 秒），矩阵 1 文件、5 通过（38.721 秒），合计覆盖不变。下一步对矩阵的每次 CLI 调用和两次嵌套合同报告记录阶段、墙钟耗时与退出状态；不得输出参数、环境或子进程内容。用真实 Node 子进程验证成功、非零退出和超时错误原样返回，并从 CI 日志确认阶段计时可见。保持预算、断言、失败传播和文档生成内容不变；阶段耗时不等于历史超时根因。

候选 `a72e929` 三平台 CI 成功。普通分区中的七项生命周期合同耗时 42.552 秒，矩阵内同一完整文件的独立报告耗时 38.333 秒（矩阵测试总耗时 48.226 秒）；这是已观测的重复工作，不是历史超时根因。Linux CI 将 `output-lifecycle.test.ts` 从普通分区移出，仅由矩阵内的新鲜全文件报告执行一次，不使用名称过滤；报告必须保留七项必需断言，并输出该文件实际通过与跳过计数。下一轮核对普通分区、矩阵分区和嵌套生命周期报告合计仍为 105 文件、1218 通过、4 跳过（新增或删除用例须解释）。本地 `npm test` 不变；保留全部超时、失败信号、隔离目录与双语漂移检查。
