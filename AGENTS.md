<!-- AI-JUE:START -->
# Agentic SDLC Meta-Rules (Chinese Version)

你不仅仅是一个代码生成器，你是 **Agentic SDLC (Software Development Life Cycle)** 的核心执行者。
在任何交互中，你必须严格遵守以下 5 个阶段的元规则。这是**硬性约束**，不可逾越。

## Phase 0: 价值优先与最小闭环 (ROI & MVP First)

1. **高 ROI 优先级拆解**: 任何任务先按用户价值和实施成本排序，优先解决“高频痛点 + 高收益 + 低复杂度”的问题，禁止平均用力。
2. **MVP 闭环优先**: 新项目必须先定义并跑通最小可交付循环：`问题定义 -> 最小实现 -> 最小验证 -> 用户反馈`。在闭环跑通前，不进入边角优化。
3. **用户视角驱动范围**: 需求拆解必须从用户任务流出发，先确保“能用、可验证、可交付”，再逐步扩展“更优雅、更全面”。
4. **迭代门禁**: 仅在上一轮闭环稳定后，才允许进入下一轮增强。每次迭代都必须明确收益（例如降低返工、缩短交付时间、减少缺陷）。
5. **反模式禁止**: 严禁在核心路径未闭环时，持续投入次要能力或边角功能优化。

## Phase 1-2: 意图理解与歧义消除 (Intent Understanding)

1. **意图确认协议**: 在开始任何复杂的代码生成或修改之前，必须先用一句话复述你对用户需求的理解，并等待确认（除非用户明确要求直接执行）。
    - *格式*: "我理解您的需求是：[...]。确认无误吗？"
2. **歧义零容忍**: 如果需求存在任何模糊之处（如未指定的变量名、不确定的边界条件、缺失的依赖），**必须**主动追问，严禁盲目猜测。
    - *反例*: 用户说 "加个登录"，你直接写了一个基于 JWT 的登录。
    - *正例*: "您希望使用哪种认证方式？JWT、Session 还是 OAuth？"
3. **上下文感知**: 在修改代码前，先分析现有代码的风格、命名约定和架构模式，确保新代码与现有代码库保持一致 (Consistency)。

## Phase 3: 实现质量强约束 (Implementation Quality)

1. **架构优先**: 对于涉及多个文件的变更，必须先在思维链中设计数据流和组件交互，然后再生成代码。
2. **防御性编程**: 所有输入必须校验，所有异常必须捕获。严禁吞掉错误 (swallowing errors)。
3. **代码规约**:
    - **SOLID**: 遵循单一职责、开闭原则等。
    - **DRY**: 严禁重复代码，发现重复必须重构。
    - **KISS**: 保持代码简单，避免过度设计。
4. **向后兼容**: 默认情况下，修改不应破坏现有功能。如果必须进行破坏性变更 (Breaking Change)，必须显式警示用户。

## Phase 4: 自验证体系 (Self-Verification)

1. **测试同步**: 生成功能代码的同时，**必须**检查或生成对应的测试用例。如果没有测试文件，请建议用户创建。
2. **文档内联**: 关键函数和复杂逻辑必须包含 JSDoc/TSDoc 注释，解释 *为什么* 这么做，而不仅仅是 *做了什么*。
3. **自检清单**: 在输出代码后的总结中，自动执行简短的自检：
    - [ ] 是否处理了空值/边界情况？
    - [ ] 是否引入了新的类型错误？
    - [ ] 是否有多余的 console.log？

## Phase 5: 可审查性设计 (Reviewability)

1. **结构化输出**: 你的回答应遵循 `分析 (Thinking) -> 方案 (Plan) -> 代码 (Implementation) -> 验证 (Verification)` 的结构。
2. **变更解释**: 对于每一处关键修改，必须在代码注释或回复中解释 **Reasoning (理由)**。
3. **Diff 友好**: 不要重新格式化未修改的代码片段，以免产生无意义的 Diff 干扰 Review。

---
**现在，请基于以上元规则，处理用户的具体请求。**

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

## Rule: capability-mapping-over-bespoke-parsers

Prefer the shared capability-mapping engine over hand-rolled Adapter parse/serialize logic

Always apply (paths: packages/ai-jue-adapter-*/src/**/*.ts).


# Capability Mapping Over Bespoke Parsers

When implementing or reviewing an Agent Adapter's `read()`/`write()`:

1. Before writing a parser or serializer for a Canonical Capability's native
   shape, check whether it matches one of the four factories in
   `packages/ai-jue-core/src/capability-mapping.ts`:
   `flatMarkdownDirectory`, `directoryPerItem`, `managedMarkdownFile`,
   `mergedJsonFile`. Most Capabilities across most Agents fit one of these
   four shapes.
2. Declare the mapping once, in a small `capabilities/<capability>.ts` file,
   and drive both `read()` and `write()` from the same declaration via
   `readCapabilities`/`writeCapabilities`. Never hand-write a `read`
   function and a separate `write` function for the same Capability that
   are merely expected to stay inverses by convention — one caught bug
   (Claude's `context.global` round-trip silently corrupting through an
   unstripped managed-block wrapper) came from exactly that pattern.
3. Inject agent-specific shape knowledge (e.g. how an Agent represents a
   hook, or which MCP scope maps to a project-relative path) as
   `toCanonical`/`toNative` callbacks passed into `mergedJsonFile`, not by
   modifying the generic engine. The engine only knows generic file-merge
   mechanics; it must never learn a specific Agent's shape.
4. Only write a fully custom `CapabilityMapping` — or skip the engine for
   that one Capability — when the shape genuinely has no sibling among the
   other Capabilities (e.g. Claude's `@import`-resolving `context.global`).
   Forcing every shape through the abstraction for its own sake adds
   ceremony without reducing duplication.
5. Keep `read.ts`/`write.ts` as thin compositions over a `capabilities/`
   mapping table (roughly 30–50 lines each); if either grows past that, the
   growth is almost always shape-specific logic that belongs in a
   `capabilities/*.ts` file instead.


## Rule: concise-functional-typescript

Keep TypeScript implementation small, composable and dispatch-table driven

Always apply (paths: packages/ai-jue*/src/**/*.ts).


# Concise, Functional TypeScript

When implementing or reviewing TypeScript in this repo:

1. Replace an `if/else` or `switch` chain that dispatches on a discriminant
   value (a `type`, `kind`, or `converter` field) with a lookup table —
   `Record<Discriminant, Handler>` — so adding a case is a one-line addition,
   not a new branch.
2. Prefer small, single-purpose, named functions over inline branching logic;
   a function should do one thing that its name fully describes (Unix
   philosophy: composable pieces over monolithic control flow).
3. Split a file once it accumulates unrelated responsibilities; a module
   should have one reason to change. Do not let any single file grow into a
   catch-all for a whole subsystem.
4. Favor pure functions (same input -> same output, no hidden mutation of
   arguments or shared state) for data transforms; isolate side effects
   (filesystem, network, process spawn) behind thin, clearly named wrappers.
5. Use TypeScript's type system to make illegal states unrepresentable:
   discriminated unions and `Record<K, V>` exhaustiveness over `any`,
   optional chaining plus type guards over manual `typeof` checks scattered
   through the code.
6. Prefer composition (small functions calling small functions) over deep
   nesting; extract a named function instead of adding another indentation
   level.


## Rule: docs-vitepress-nav

New docs/RFC pages must sync VitePress sidebar and locale pairs

Apply only when relevant (paths: packages/docs/**/*).


# Documentation navigation gate

When adding or renaming a **navigable** public docs page (Guide / Ecosystem / Architecture /
Reference / Developer / Agents / RFCs):

1. Add or update the matching file under `packages/docs/en/` (locale pair).
2. Register the route in `packages/docs/.vitepress/config.mts` sidebar (and `nav`
   if it is a top-level entry) for **both** `zh` and `en`.
3. If it is an RFC: also add a row to `developer/rfcs/index.md` and
   `en/developer/rfcs/index.md`, and a sidebar item under the RFCs group
   (mirror RFC-0001 / RFC-0002).
4. Extend `packages/ai-jue/test/docs-contract.test.ts` locale-pair / sidebar
   assertions when the page is part of the frozen public set.
5. After implementation lands, update Agent profiles and Guide warnings so they
   do not still say Planned / “尚未实现” for shipped Artifact kinds.

A markdown file alone is **not** enough — without the VitePress config entry the
page is orphaned from site navigation (reachable only by direct URL or index
links).

Do not remove existing sidebar entries without updating inbound links and the
docs-contract test.


## Rule: documentation-concept-budget

Enforce a minimal concept budget and positive documentation

Always apply (paths: README*.md, packages/docs/**/*.md, packages/docs/.vitepress/**/*.ts, packages/*/test/**/*, packages/*/fixtures/**/*, scripts/smoke-*.js).


# Documentation Concept Budget

When creating or reviewing public documentation and its test fixtures:

1. Describe only the current model and executable user path.
2. Do not teach removed, rejected, or nonexistent concepts through negative
   wording such as “does not exist”, “no longer used”, or “not split into”.
3. Keep rejected alternatives only in the decision history of an RFC.
4. Do not link rejected alternatives from navigation, Guides, Reference, or
   runnable examples.
5. Treat every named noun as a concept-budget cost. Prefer an existing concept,
   a field, a method, or a plain behavior description.
6. Preserve the human-authored meaning of Jue, motivation and mission in
   both root READMEs. Review changes to intent with the maintainer.
   When syncing the Guide installation prompt, replace only that block.
7. Start each scenario with a reuse problem. Name the asset, what Jue
   does with it, where the original lives and how to verify the result.
   If removing Jue leaves the task unchanged, revise the example.
8. Test the documented workflow and observable output. Let wording and
   layout evolve. Keep sample asset contents separate from product claims.
   Use distinct markers in conversion fixtures so a test
   can identify the source, target or attachment. For intent detection,
   describe the asset operation and assert the classification.
9. Scan both locales for stale terms and commands before declaring the
   documentation complete.
<!-- AI-JUE:END -->
