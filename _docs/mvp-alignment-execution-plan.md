# ai-jue MVP 目标对齐持续执行方案

> 文档位置：`_docs/mvp-alignment-execution-plan.md`
> 适用对象：后续接手执行的 AI Agent / 维护者
> 目标：系统修复当前代码层与文档层偏离产品初衷的断层，交付完全匹配「跨 Agent、用户空间、跨设备资产一键复用」诉求的 MVP 版本。

---

## 1. 产品初衷与最终 MVP 验收标准

### 1.1 用户核心诉求（North Star）
1. **项目资产一键适配新 Agent**：把用户项目中已有的 Agent 原生资产（`.claude/`、`.cursor/`、`.codex/` 等）无损抽离为 Canonical 资产（`.ai/`），一键适配到目标新 Agent。
2. **提升到用户空间，跨 Agent 一键复用**：支持将项目或个人通用资产通过 `--scope user` 提升到用户空间（`~/` 原生路径），切换其他 Agent 时一键复用。
3. **跨设备、跨 Agent 资产复用**：通过个人/团队资产仓库（Git + `ai-jue.lock` + `--frozen` + 凭据脱敏边界），在新设备上一键恢复全部目标 Agent 资产。
4. **内置 Preset 资产运营 Skill**：在内置 `jue-preset-base` 中提供成体系的 Skill，让 Agent 直接替用户完成**资产抽离、本地同步、跨设备同步**。
5. **场景驱动的 Guide 教程**：文档以真实用户场景为主线，消除“通用编码 Prompt 教程劫持入口”的叙事偏离，清理全部废弃命令与事实冲突。

### 1.2 必须遵守的仓库架构红线（来自 `AGENTS.md`）
- **六概念封闭**：稳定概念仅限 `Capability`、`Preset`、`Canonical DSL`、`Extension`、`Adapter`、`Artifact`，禁止新增第七个概念。
- **三命令用户面**：用户核心 CLI 只保留 `jue init`、`jue apply`、`jue inspect`；反向抽离与跨 Agent 适配必须收敛在这三个命令内，**不得**新建平行顶层命令，也**不得**继续扩展已废弃的 `jue format` / `jue validate`。
- **双语一致性**：
  - `packages/jue-preset-base/skills/<name>/` 必须成对提供 `SKILL.md` 和 `SKILL.en.md`（受 `npm run check-base-i18n` 强制检查）。
  - `packages/docs/guide/` 与 `packages/docs/en/guide/` 及 `packages/docs/.vitepress/config.mts` 中英文侧栏必须同步更新。
- **正向文档契约**：稳定文档（README、Guide、Specs、Reference）只做正向定义，不得写入内部演进碎碎念或对已删除概念的否定句；未实现能力必须如实标注。
- **安全与门禁**：严禁泄露凭据/个人路径；最终必须通过 `npm run release-gate:v1.1` 全量门禁。

---

## 2. 问题清单基线（代码 + 文档）

本节记录 Phase 0 建立时的基线问题。后续 Phase 的完成状态以当前代码、测试和
实现状态页为准，基线条目不代表当前仍未修复。

### 代码层 6 大问题
1. **C1（反向抽离断层）**：5 个 Adapter 均已实现 `read()`，但 CLI 仅在 `extension.ts --fixtures` 调用过；用户侧仅剩已废弃的 `jue format`（硬编码旧规则、丢弃 Skill 嵌套资源、把 `.mcp.json` 错放到 `tools/`）。
2. **C2（用户空间覆盖残缺）**：仅 Claude 完整支持 `user` scope；Cursor 虽声明 `user` scope 但 `write.ts` 硬编码仅限 MCP（带 rules/skills 直接抛错）；Codex / OpenClaw / Hermes 均未支持 `user` scope，`apply --all --scope user` 整批失败。
3. **C3（强耦合项目 `cwd` 与 `node_modules`）**：配置与 Adapter 发现强绑定当前项目目录，缺少指定个人资产仓库/配置路径（如 `--config` / 资产根）平滑同步到用户空间的能力。
4. **C4（`jue init` 与新架构脱节）**：`init.ts` 不探测项目已有 Agent 配置、不询问目标 Agent、不在 `ai.config.js` 中生成 `extensions` 与 `targets`，初始化后无法直接 `apply`。
5. **C5（多目标 `apply --all` 遇 `unsupported` 整批阻断）**：`core-apply.ts` 在准备阶段遇到单个目标不支持某能力（如 Hermes 不支持 `rules`/`hooks`）即抛 `UnsupportedCapabilityError` 阻断全部目标，缺少显式容错/可移植子集策略。
6. **C6（内置 Preset 零资产运营能力）**：`jue-preset-base` 只有通用编码协作 Skill（`skills/ai-jue`）与 9 个编码命令，缺少资产抽离、本地同步、跨设备同步 Skill。

### 文档层 5 大问题
1. **D1（入口叙事跑偏）**：首页、`README.md`、`what-is-ai-jue.md`、`start-with-a-prompt.md` 将“复制通用编码 Prompt”作为第一入口，稀释“跨 Agent / 跨设备资产复用”核心定位。
2. **D2（核心场景隐身）**：整个 `packages/docs/guide/` 无任何篇幅讲解 `--scope user` 用户空间提升与个人资产库跨设备恢复。
3. **D3（推荐已废弃命令）**：`daily-workflows.md`、`migration.md` 仍教 `jue format`；`creating-a-preset.md`、`local-preset-development.md` 仍教 `jue validate`。
4. **D4（多处事实冲突与过时示例）**：
   - ESM 配置文件名在 `getting-started.md`（`ai.config.js`）与 `daily-workflows.md`（`ai.config.cjs`）矛盾；
   - `configuration-guide.md` 示例 `extensions` 缺 `openclaw`/`hermes` 但 `targets` 写了它们；
   - `integration.md` 停留在旧版写法（未装 Adapter、无 `extensions`）；
   - `presets.md` 写“七个高频命令”，实际 `jue-preset-base/commands/` 有 9 个。
5. **D5（心智负担过重）**：Guide 按内部架构概念（7 术语表 + 空项目配起）而非用户真实痛点场景组织。

---

## 3. 分阶段持续执行方案

> 执行纪律：严格按 Phase 1 → Phase 5 顺序推进；每个 Phase 完成后必须运行本阶段验证命令、更新第 4 节进度表，并形成一个清晰可回滚的独立 commit，再进入下一阶段。

### Phase 1：打通反向抽离与升级 `jue init`（解决 C1、C4）

**目标**：让用户能通过非废弃的核心命令，把项目现有 Agent 配置无损抽离到 `.ai/`，并生成可直接 `apply` 的配置。

**具体任务**：
1. **实现 Canonical → `.ai/` 序列化模块**（如 `packages/ai-jue/src/canonical-writer.ts`）：
   - 输入：`CanonicalDocument` + 目标 `.ai/` 路径 + 冲突策略（默认不覆盖已有文件，支持 `--dry-run` 预览差异）。
   - 输出：按 Canonical 目录契约写入 `.ai/AGENTS.md`、`.ai/rules/`、`.ai/commands/`、`.ai/agents/`、`.ai/hooks/`、`.ai/mcp.json`、`.ai/skills/<id>/SKILL.md`，**必须完整保留 Skill 的 `references/`、`scripts/`、`assets/` 嵌套子目录文件**。
   - 集成 `ai-jue-core` 的 `assertNoLiteralCredentials` 安全检查：发现明文密钥时阻断写入并给出脱敏提示（替换为 `${ENV_VAR}`）。
2. **将 `adapter.read()` 接入核心命令面**（严格保持三命令 `init`/`apply`/`inspect`）：
   - **升级 `jue init`**（`packages/ai-jue/src/commands/init.ts`）：
     - 自动扫描项目根目录已有 Agent 痕迹（复用 `adapter-discovery` / `metadata.discovery`）；
     - 支持 `--from <adapter>`、`--dry-run`、`--yes`（非交互模式，便于自动化与内置 Skill 调用）；
     - 当探测到已有原生配置或显式传入 `--from <adapter>` 时，调用对应 Adapter 的 `read()` 预览并抽离资产到 `.ai/`；
     - 交互/参数选择目标 Agent，在生成的 `ai.config.js`（ESM 用 `export default`，CJS 用 `module.exports =`）中自动写入正确的 `extensions` 与 `targets` 字段，移除冗余的空 `mcp`/`agents` 注释噪声。
   - **扩展 `jue apply --from <adapter>`**（可选直通增强）：
     - 支持 `jue apply --from <sourceAdapter> --adapter <targetAdapter> [--dry-run]`：直接通过 `sourceAdapter.read()` 得到 Canonical 文档，再经 `targetAdapter.write()` 预览/适配到目标 Agent，实现真正的一键跨 Agent 适配。
3. **测试补齐**：
   - 新增 `canonical-writer.test.ts`：覆盖 6 类原子能力 + `context.global` + Skill 嵌套附件无损写入 + 明文凭据拒绝 + 冲突保护。
   - 新增 `init.test.ts` 与跨 Agent 端到端测试：模拟含 `.claude/`（含嵌套 skill 文件与 `.mcp.json`）的项目 → `jue init --from claude --yes` → `jue apply --adapter codex --dry-run` / `apply`，验证零丢失。

**Phase 1 验收门禁**：
- `npm run build && npm test` 全绿；
- 新命令路径零废弃告警，且 `jue format` 未被破坏（保持向后兼容与 deprecated 提示）。

---

### Phase 2：补齐用户空间（`--scope user`）、多目标容错与资产库解耦（解决 C2、C3、C5）

**目标**：让「提升到用户空间 → 切其他 Agent 一键复用」与「多目标 `apply --all`」在真实场景下顺畅跑通。

**具体任务**：
1. **核验并补齐主流 Adapter 的 `user` scope 支持**（遵循 RFC-0003）：
   - **Codex**（`packages/ai-jue-adapter-codex`）：核验官方用户级目录（`~/.codex/` 下的 `AGENTS.md`、`skills/`、`config.toml` MCP 等），声明 `supportedScopes: ["project", "user"]`，实现对称的 `read()` / `write()` 与合同测试。
   - **Cursor**（`packages/ai-jue-adapter-cursor`）：核验 Cursor 官方用户级能力边界（`~/.cursor/mcp.json`、`~/.cursor/skills/`、`~/.cursor/rules/`、`~/.cursor/commands/`、`~/.cursor/agents/` 等以官方实测为准），解除 `write.ts` 中“仅限 MCP”的硬编码限制；对官方确实不支持用户级落盘的能力，明确声明或按策略降级，不得静默丢失。
   - **OpenClaw / Hermes**：核验其官方用户级工作区/配置路径；若原生即支持用户级目录（如 `~/.openclaw/`、`~/.hermes/`），补齐 `user` scope；若明确不适用，在支持画像与错误提示中清晰说明原因。
2. **多目标 `apply --all` 对 `unsupported` 能力的显式容错策略**：
   - 在 `ai.config` 的 `targets.<target>` 中支持可选字段 `onUnsupported: "error" | "skip"`（默认 `"error"`，保持 fail-closed 向后兼容），同时支持 CLI 参数 `--skip-unsupported`。
   - 当配置或参数允许跳过时，`core-apply.ts` 在准备阶段剥离该目标不支持的能力子集、打印结构化告警（明确列出被跳过的能力名与数量），继续完成该目标及其他目标的 `apply`，不再整批阻断。
3. **支持指定配置/个人资产库路径（解耦当前业务目录）**：
   - 为 `jue apply` 和 `jue inspect` 增加 `--config <path>`（或 `--source <dir>`）支持：允许用户在任意目录或非 Node 业务仓库中，直接指向自己的个人资产仓库（含 `ai.config.js`、`.ai/`、`node_modules`），一键将资产应用到当前项目或 `--scope user` 用户空间。
4. **测试补齐**：
   - 为 Codex、Cursor（及适用目标）补齐 `user-scope.test.ts`；
   - 补齐 `apply --all --scope user`、`--skip-unsupported` 与 `--config <path>` 的集成测试。

**Phase 2 验收门禁**：
- `npm run build && npm test` 全绿；
- `packages/docs/developer/implementation-status.md` 与 `packages/docs/agents/*.md` 同步反映最新实测状态。

---

### Phase 3：内置 Preset 新增「资产运营 Skill 组」（解决 C6）

**目标**：让用户无需死记 CLI 参数与配置文件结构，直接用自然语言指挥 Agent 借助 `jue-preset-base` 内置 Skill 完成资产全生命周期管理。

**具体任务**：
1. 在 `packages/jue-preset-base/skills/` 下新增 **3 个中英双语 Skill**（每个均含 `SKILL.md` 与 `SKILL.en.md`，保持语义完全等价、精炼可执行，无冗余研究背景废话）：
   - **`jue-extract`（资产抽离）**：
     - 触发场景：用户想把当前项目的 `.claude/` / `.cursor/` / `.codex/` 等资产抽离成可复用资产，或把项目资产提升为 Preset / 个人资产库条目。
     - 执行契约：扫描现有原生资产 → 分类清单（项目私有 vs 可复用公共资产 vs 目标私有 `tools.<target>`）→ 凭据与隐私脱敏审查（禁止明文密钥/内网隐私进入公共资产）→ 调用 `jue init --from <adapter> --dry-run` 预览 → 用户确认后落盘 `.ai/` 或目标 Preset 目录 → 用 `jue inspect --diagnostics` 校验。
   - **`jue-sync-local`（本地跨 Agent 与用户空间同步）**：
     - 触发场景：用户想把当前资产适配到新 Agent，或把资产提升到用户空间（`--scope user`）实现跨项目/多 Agent 复用。
     - 执行契约：确认来源（当前项目 `.ai/` 或指定资产库）与目标（Agent 列表、`project` 或 `user` scope）→ 先跑 `jue apply ... --dry-run` 展示新增/修改/降级/跳过项 → 取得用户确认 → 执行正式 `jue apply` → 执行 `jue apply --check` 与 `jue inspect --diagnostics` 输出验证证据。
   - **`jue-sync-remote`（跨设备同步与新机恢复）**：
     - 触发场景：用户要把本机沉淀的资产推送到个人/团队 Git 资产仓库，或在新设备上恢复全部 Agent 资产。
     - 执行契约：
       - **推送方向**：检查变更 → 强制脱敏与隐私扫描（排除运行时缓存/会话/密钥）→ 校验 `ai-jue.lock` → 提示用户确认后提交/推送（不擅自 `git push`）；
       - **恢复方向**：拉取资产仓库 → 安装依赖 → 执行 `jue apply --all --check --frozen` / `--dry-run` → 确认后一键应用到本机目标 Agent（项目级或 `--scope user` 用户空间）→ 输出各 Agent 就绪报告。
2. **同步更新 Preset 文档与规范**：
   - 更新 `packages/jue-preset-base/README.md` 与 `README.en.md`；
   - 更新 `packages/docs/specs/preset-base.md` 与 `packages/docs/en/specs/preset-base.md`。

**Phase 3 验收门禁**：
- `npm run check-base-i18n` 通过；
- `npm run smoke-apply` 与 `npm run privacy-scan:release` 通过；
- 核对 3 个 Skill 中出现的所有 `jue` 命令均可在真实 CLI 中运行。

---

### Phase 4：按用户场景重构 Guide 教程与清理全部事实漂移（解决 D1–D5）

**目标**：彻底扭转文档叙事，使中英文官网、README、Guide 全部围绕「跨 Agent 适配 → 提升用户空间 → 跨设备复用 → 内置 Skill 自动化」展开，且零废弃命令、零事实冲突。

**具体任务**：
1. **重塑首页与 README 入口**（`packages/docs/index.md`、`packages/docs/en/index.md`、`README.md`、`README.en.md`）：
   - 首屏聚焦核心价值：“一次沉淀，跨 Agent、跨设备一键复用你的 AI 资产”；
   - 核心快速开始直接展示三大真实场景命令（抽离适配新 Agent / `--scope user` 提升用户空间 / 跨设备 `--frozen` 恢复）；
   - 将“复制一段通用编码 Prompt”降级为 `jue-preset-base` 预设体验区，不再抢占平台首屏。
2. **按用户场景重构 Guide 侧边栏与正文**（同步更新 `packages/docs/guide/`、`packages/docs/en/guide/` 及 `packages/docs/.vitepress/config.mts`）：
   - **开始使用（按真实用户路径排序）**：
     1. `what-is-ai-jue.md`：一句话定位与核心场景总览（精简概念，不堆内部术语）；
     2. `getting-started.md`：快速上手——把现有项目资产一键适配到新 Agent（`jue init --from` + `jue apply --dry-run` → `apply`）；
     3. `user-scope-and-reuse.md`（新增，或整合进 `daily-workflows.md`）：提升到用户空间，跨项目与多 Agent 一键复用（`--scope user`、`--config`、各 Agent 用户空间支持矩阵）；
     4. `cross-device-sync.md`（新增，或重构 `daily-workflows.md`）：跨设备同步与新机恢复（个人资产库模式、Git + `ai-jue.lock` + `--frozen`、凭据与运行时边界）；
     5. `presets.md`：官方预设与内置资产运营 Skill（重点介绍 `jue-extract` / `jue-sync-local` / `jue-sync-remote` + 9 个编码命令，并将 `start-with-a-prompt.md` 作为零安装体验附录链接）；
     6. `migration.md`：跨 Agent 迁移与能力降级说明（彻底移除 `jue format`，改用 `jue init --from` / `jue apply --from` 与 `--skip-unsupported`）；
     7. `configuration-guide.md`：项目与多目标配置指南（修复 `extensions` 与 `targets` 示例一致）。
   - **创建与集成**：
     - `creating-a-preset.md`、`local-preset-development.md`：移除已废弃的 `jue validate`，改为 `jue apply --dry-run` / `--check` 与 `jue inspect --diagnostics`；
     - `extensions.md`、`integration.md`：更新 `integration.md` 补齐 `extensions` 与 Adapter 安装示例，确保照抄即可运行。
3. **清理全部已知事实冲突**：
   - 统一 ESM 配置文件名为 `ai.config.js`（`export default`），消除 `ai.config.cjs` 冲突；
   - 修复 `presets.md` 命令数量描述（7 → 9 + 4 个 Skill）；
   - 同步更新 `packages/docs/reference/cli/workflow.md`（及英文版），补充 `--from`、`--config`、`--skip-unsupported` 与新 `jue init` 行为；
   - 同步更新 `packages/docs/developer/implementation-status.md`（及英文版）。

**Phase 4 验收门禁**：
- `npm run docs:build` 零错误通过；
- `vitest run` 中的全部 `docs-contract` 测试通过；
- 全仓 `grep` 确认 `packages/docs/guide/` 与 `packages/docs/en/guide/` 不再推荐 `jue format` 或 `jue validate`。

---

### Phase 5：全量 MVP 端到端验收与发布门禁

**目标**：用真实隔离环境端到端跑通全部用户理想场景，确保最终提交的 MVP 可直接交付使用。

**具体任务**：
1. 编写或扩展端到端验收脚本（如 `scripts/smoke-mvp-scenarios.js`），在完全隔离的临时目录与临时 `HOME` 下自动跑通以下 4 条真实闭环：
   - **闭环 1（现有项目资产一键适配新 Agent）**：构造含 `.claude/`（含嵌套 `skills/<id>/references/guide.md`、`.mcp.json`、`CLAUDE.md`、`rules/`）的项目 → `jue init --from claude --yes` → `jue apply --adapter codex --dry-run` → `jue apply --adapter codex` → 校验生成结果与嵌套附件完整保留。
   - **闭环 2（提升到用户空间，跨 Agent 复用）**：对同一资产执行 `jue apply --adapter claude --adapter codex --scope user`（指向隔离 `HOME`）→ 校验两者的用户级目录均正确落盘且二次 `apply --check` 退出码为 `0`。
   - **闭环 3（多目标 `apply --all` 遇 `unsupported` 显式容错）**：在含 `rules` 的项目中对多目标执行 `--skip-unsupported` → 校验所有目标正常收敛、不整批阻断且输出结构化跳过告警。
   - **闭环 4（跨设备恢复 + 凭据安全）**：模拟新设备目录拉取配置与 `ai-jue.lock` → `jue apply --config <asset-repo> --scope user --check --frozen` → 校验零漂移恢复，且含明文密钥的资产在抽离/写入前被拦截。
2. 运行完整仓库门禁并记录实测结果：
   ```bash
   npm run build
   npm test
   npm run docs:build
   npm run check-consistency
   npm run check-base-i18n
   npm run smoke-apply
   npm run smoke:preset-local
   npm run security-scan:tracked
   npm run privacy-scan:release
   npm run release-gate:v1.1
   ```
3. 核对 `git status` 与 `git diff --stat`，确保无多余临时文件、无未跟踪垃圾文件、提交历史清晰。

---

## 4. 执行进度跟踪表（Checkpoint Ledger）

> 后续 Agent 每完成一项请将 `[ ]` 更新为 `[x]`，并补充 commit hash 与验证摘要。

- [x] **Phase 1**：反向抽离接入 `adapter.read()` + 升级 `jue init` + 单元测试与集成测试 — 实现提交 `1dd42d0`；`npm run build` 8/8，`npm test -- --no-file-parallelism` 95 files / 868 tests 通过，`git diff --check` 通过
- [x] **Phase 2**：补齐 Codex/Cursor/OpenClaw/Hermes `--scope user` + `--skip-unsupported` + `--config` + 测试 — 实现提交 `86f4a5a`；`npm run build` 8/8，`npm test -- --no-file-parallelism` 97 files / 876 tests 通过，docs-contract 15 tests 与 `docs:build` 通过，`git diff --check` 通过
- [x] **Phase 3**：`jue-preset-base` 新增 `jue-extract`、`jue-sync-local`、`jue-sync-remote` 双语 Skill + 规范同步 — 实现提交 `1e84ade`；`check-base-i18n`、Preset 集成 5 tests、`smoke-apply`、release privacy scan 8 packages 与 `git diff --check` 通过
- [x] **Phase 4**：按用户场景重构中英文 Guide / README / 首页 + 清理全部废弃命令与事实冲突 + `docs:build` 通过 — 实现提交 `056fed1`；docs-contract 17 tests、`docs:build` 与 `git diff --check` 通过
- [x] **Phase 5**：4 条 MVP 真实闭环端到端脚本验收 + 全量发布门禁 — 实现提交 `963820a`；`smoke:mvp` 4/4 闭环通过，`npm run build` 8/8、`npm test` 97 files / 893 tests、`docs:build`、`check-consistency`、`check-base-i18n`、`smoke-apply`、`smoke:preset-local`、`security-scan:tracked`、`privacy-scan:release`（8 packages）与 `release-gate:v1.1` 全部通过，`git diff --check` 通过
