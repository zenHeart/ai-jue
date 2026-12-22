# ai-jue Internal Governance

本文件定义 `ai-jue` 仓库内部协作约束，用于 `jue-preset-internal` 自举场景。

## 1. 目标

- 保障仓库持续迭代时的语义一致性（README/docs/spec/实现一致）。
- 保障变更质量（可验证、可回滚、可审查）。
- 保障最小知识原则（不引入额外用户概念）。

## 2. 执行原则

1. 先文档后实现：先修正文档语义，再改代码。
2. 架构优先：复杂变更先给设计边界与验证策略。
3. 小步提交：每次变更保持最小范围，确保可独立验证。
4. 向后兼容：默认保持兼容；破坏性变更必须显式标注。
5. 失败显式化：不允许静默降级或吞错。

## 3. 仓库治理检查清单

- 是否对齐当前 `TODO.md` 优先级与范围边界。
- 是否对齐 `packages/docs/architecture/adapter-standardization.md` 的能力映射原则。
- 是否对齐 `README.md` 与 `packages/docs` 的规范叙述。
- 是否补齐相应测试/脚本验证与回归说明。

## 4. 预设边界

- `jue-preset-base`：提供通用用户场景能力。
- `jue-preset-internal`：仅提供本仓治理、自举与扩展开发约束。
- internal 不承载通用业务命令，不替代 base。

## 5. 适配与资产约定

- 规范目录：`AGENTS.md`、`commands/`、`rules/`、`hooks/`、`tools/`（按需启用）。
- `commands` 元数据统一写入 `prompt.md` YAML frontmatter。
- 不使用历史冗余概念与中间字段。

## 5.1 自举能力集

- 本仓根 `AGENTS.md` 由 Jue 生成。修改预设来源后在根目录执行 `npm run bootstrap`，同步提交根指令。用 `npm run smoke-apply` 检查生成结果，在 macOS 或 Linux 用 `npm run verify:bootstrap` 核对 Codex 的技能清单和请求正文。
- macOS 上的 VS Code 扩展宿主测试统一用 `node scripts/verify-vscode-native.js [suite.cjs]` 启动。先按 `packages/vscode-extension/README.md` 构建。临时用例只导出 `run()`，由启动器隔离 HOME、编辑器配置和钥匙串。
- `skills/adapter-creator` 提供新 Adapter 的能力映射、Artifact、往返和原生确认
  设计路径。
- `ai-jue-core/testkit` 提供可复用的 Adapter 合同测试。
- `jue inspect --extension`、`jue apply --dry-run` 和 `jue apply --check` 提供
  Extension 加载、差异预览和 CI 校验入口。
- 本 Preset 只提供声明式开发资产与治理规则；目标映射、Artifact strategy 和
  执行机制分别归 Extension 与 Core 所有。
- 保持最小合同与单一事实源。Adapter 使用薄层声明式映射，Extension 复用 npm
  元数据和现有 API；只有第二个真实用例与可执行测试证明复用价值时才新增公共抽象。

## 6. 架构语义门禁

1. Jue 的稳定概念集合封闭为：`Capability`、`Preset`、`Canonical DSL`、
   `Extension`、`Adapter`、`Artifact`。新增第七个概念必须先提交 RFC，证明现有
   六个概念无法表达，并说明删除或合并过的替代方案。
2. `Canonical DSL` 是正反转换的唯一中间层；不得再创建 Graph、Model、IR 等并行
   语义层。
3. `Extension` 是唯一可执行扩展机制；`Adapter` 是其中针对一个 Agent 的完整
   转换单元。读取、写入、比较、确认等只作为 Adapter 方法，不得升格为插件类型。
4. `Artifact` 统一表示配置、目录、Plugin、Bundle 等目标产物；目标平台术语不得
   反向污染公共模型。
5. 优先复用 npm、Node.js 和目标 Agent 的既有包、配置与发现机制。Jue 专属字段
   只允许承载标准生态无法表达且执行前必须读取的信息；不得新建独立 manifest。
6. 用户核心 CLI 只包含 `jue init`、`jue apply`、`jue inspect`。预览使用
   `apply --dry-run`，CI 使用 `apply --check`，诊断使用
   `inspect --diagnostics`；内部阶段不得各自变成命令。
7. README、文档或实现变更必须核对中英文一致性、旧术语与旧命令。
   架构与 Reference 定义理想合同；Developer 文档记录实现状态和 Roadmap。未
   实现能力必须明确标记，禁止以示例暗示可用。可导航文档/RFC 必须同步
   `.vitepress/config.mts` 中英文侧栏与 `docs-contract` 测试；见
   `packages/jue-preset-internal/rules/docs-vitepress-nav/prompt.md`。
8. 稳定文档只做正向定义。已删除、未采用或不存在的术语、命令和抽象不得以
   “不支持”“不再使用”“不会拆分”等否定句出现在 README、Guide、Architecture、
   Specification、Reference 或 Agent profile。确需保留的取舍原因只写入 RFC 的
   背景/备选方案，且不得重新进入导航和用户任务流。
9. 文档评审必须删除“解释一个不存在对象”的段落。判断标准：移除该句后，读者
   是否仍能仅凭正向合同完成配置或实现；若能，则该句属于认知负担，应删除。
10. 文档叙述必须自洽：每条陈述在文档自身的阅读顺序中必须有来源锚点，陌生读者
    通读至该句时不得产生“这句话从哪来的”疑问。
    - **来源**：引用的概念、编号、结论必须在前面已出现或当场定义；内部编号
      （如 JUE-xxx、issue 号）必须附 GitHub 链接，否则只写结论本身不引编号；
      引述外部事实（如官方文档能力）必须带核验时间戳。
    - **视角**：正文只陈述“现在是什么”。禁止复述思维过程与历史纠偏（“曾结论”
      “已实现”“第二表面”等）；演进沿革只允许写入 RFC 背景且必须可追溯，
      不得以否定句或引号形式重新印刷已被推翻的结论。
    - **术语**：新术语首次出现即一句话定义；无法一句话定义的术语不引入。
      全文一词一义，禁止同一术语在不同章节承载不同含义。
11. **变化放大门禁**：公共能力的基线和缺省只允许由 Core 在一处定义，Extension
    默认导出是 Adapter 方法与能力元数据的唯一事实源。若新增一个能力值要求所有
    Adapter 重复添加相同声明，必须先把共同语义收敛到宿主缺省；CLI 只调用校验后
    的 Adapter 对象，不得从包顶层导出重建并行插件合同。
12. **新鲜构建门禁**：Adapter 导入的仓库内包必须以相同有界版本同时出现在
    `peerDependencies` 与 `devDependencies`。前者定义消费者兼容性，后者建立 Turbo
    构建图；不得用运行时 `dependencies` 制造构建顺序。发布合同必须验证该关系，
    且 release 脚本同步更新两处版本范围。
