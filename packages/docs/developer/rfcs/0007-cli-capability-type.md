# RFC-0007：CLI 作为第七类原子 Capability

> 状态：Proposed
> 关联：[Issue #42](https://github.com/zenHeart/ai-jue/issues/42)、
> [RFC-0002](0002-plugin-artifact-apply.md)、
> [RFC-0003](0003-apply-scope-target-root.md)、
> [RFC-0005](0005-directory-per-item-prune.md)

## 背景

能力包今天能给 Agent 的都是“被读取的内容或配置”：`rule`、`command`、
`skill`、`agent` 是文本，`hook` 是配置，`mcp` 是服务连接配置。没有一类能
表达“需要被安装到机器上、带版本与生命周期的可执行文件”。

真实需求（2026-11-28 由仓库所有者提出）：能力包预打包一个 CLI 作为能力的
一部分，`apply` 时按场景预装到位，使 Agent 同时拿到指令（如 `SKILL.md`）
与可直接执行的工具。Skill 自带的 `scripts/` 只能随 bundle 落文件，不保证
在 `PATH` 上、没有版本锁定、不能按平台选择二进制、卸载不联动；第三方 CLI
目前只能靠手工安装或整包同步，不经过 Capability 引用与 lock。

现有 `tools/<tool>/` 是目标私有的非 Canonical 配置直通，没有安装语义、
没有 lock、没有跨目标一致性，无法承载这类能力。

与 Hermes `cron` 先例的区别：`cron` 是单个目标的调度数据直通，未决问题是
“是否收编一个目标私有字段”；CLI 是跨目标、跨平台的可执行分发，若放进
目标私有字段，每个 Adapter 都要各写一份安装逻辑，与变化放大门禁冲突。

本 RFC 不新增第七个顶层概念。稳定的六个概念（`Capability`、`Preset`、
`Canonical DSL`、`Extension`、`Adapter`、`Artifact`）保持封闭；`cli` 是
`Capability` 概念下新增的一个类型叶，与 `mcp` 当年成为第六类的路径相同。

## 目标

1. `CapabilityType` 增加 `cli`，`CapabilityRef` 形状不变，来源与版本锁定
   复用现有 `file:` / `npm:` / `github:` 来源与 `ai-jue.lock`。
2. Canonical 为 `cli` 叶定义声明式合同：装什么、从哪来、按平台选哪个工件。
3. `apply` 按 scope 安装：被引用且被选中的 CLI 才安装，安装位置由 Core
   一处定义，Adapter 不各自实现安装。
4. 生命周期与 lock 一致：安装、更新、退役都可由 `--dry-run` / `--check`
   在写入前规划和报告。
5. 复用现有 Capability、Preset、ArtifactChange 与 RFC-0005 的可恢复删除
   语义。

## 非目标

- 新增第七个顶层概念，或新增 `jue` 子命令（安装是 `apply` 的一部分）。
- 做通用包管理器：不解析依赖树，不替代 npm / brew 等生态工具。
- 执行来源中的安装脚本（延续 Capability 来源规范：来源代码不执行）。
- 管理 CLI 的运行时配置与凭据（归 `tools.<target>` 与 CLI 自身）。
- 保证 CLI 在目标运行时的沙箱策略内可执行（沙箱归目标运行时）。

## 候选方案

1. **`cli` 第七类原子 Capability**（采用）：进入 Canonical 与 lock，跨目标
   一致，安装语义由 Core 统一定义。
2. 增强 `tools/<tool>/` 逃生舱：目标私有、无 Canonical、无 lock，每个
   目标各写一份安装逻辑，违反变化放大门禁。
3. 塞进 Skill 的 `scripts/`：无 `PATH` 保证、无版本锁定、不能按平台选择
   二进制、退役不联动。
4. 当作 `mcp` 的一种：语义错误。`mcp` 表达协议服务的连接配置，不安装
   工件；而 stdio MCP 服务恰恰常需要一个先装好的二进制，那正是 `cli`
   要解决的上游问题。

## 决策

采用方案 1。当前状态是 Proposed，不得当已接受合同实现；推到 Accepted
后才进入 Roadmap 与实现。

## 详细合同

- 引用：`type: "cli"`，字段与现有 `CapabilityRef` 完全一致
  （`source`、`ref`、`path`、`config`、`integrity`）。
- 身份：Capability 名 + 工件内容哈希。安装后的可执行名（`bin`）必须是
  单一安全路径段。
- 来源语义：`npm:` 取精确版本包内的工件，不运行其安装脚本；`github:`
  取固定 `ref` 下的工件；`file:` 取本地工件。版本只由来源的精确版本或
  不可变 `ref` 承载，禁止浮动版本。
- 平台选择：可选的平台映射（os / arch → 来源内工件路径）；缺省时单一
  工件适用于所有平台。映射字段的最终落位见未决问题。
- 完整性：远程来源的 `integrity` 对 `cli` 强制要求（可执行工件严于
  一般 Capability 的现行口径），不符必须阻塞。
- 安装位置（Core 一处定义的基线）：user scope 装入 Jue 受管的用户级
  目录，project scope 装入项目内受管目录；不写系统目录、不提权、不改
  shell 配置。最终目录形态见未决问题。
- 场景激活：跟随现有 Capability 选择机制——被 Preset 或项目引用、且
  本次 `apply` 选中才安装；未引用的不装。
- 更新：复用 `capability update` 的原子更新与 lock 刷新；`--frozen`
  禁止隐式刷新。
- 退役：引用被移除后，下次 `apply` 只退役 lock 中有记录的受管工件，
  按 RFC-0005 的可恢复 `delete` 语义执行；非受管同名文件永不触碰。
- 冲突：目标位置已有非受管同名文件时，写入前失败并报告，不静默覆盖。
- 规划一致性：`--dry-run` 与 `--check` 使用同一规划、零写入；`check`
  报告 `missing` / `drifted` / 非受管冲突。

## 安全

- 可执行工件是最高风险面：强制 `integrity`、禁止浮动版本、来源脚本
  不执行、只安装 lock 校验过的工件。
- 安装不提权，不写系统目录；只给受管工件设置可执行位。
- 诊断只含脱敏路径、名字与计数，不输出凭据与工件内容。

## 兼容 / 迁移

- 纯新增类型：现有六类、Preset 与引用形状不变；`tools.<target>` 不变。
- lock 条目已保存 `type` 字段，新增 `cli` 取值向后兼容；旧版本 Jue 读到
  `cli` 引用会以 unknown type 显式失败，实现时须在文档标注最低版本。
- 本 RFC Accepted 后，`capability-source` 与 `canonical-model` 两份规范
  同步把原子 Capability 集合更新为七类，并标注核验日期。

## 验收标准

- 中性 fixture：一个 `cli` Capability 分别以三种来源各引一次，`apply`
  后工件落受管目录、可执行、哈希与 lock 一致。
- project / user 两个 scope 的安装位置各自正确，互不污染。
- 移除引用后只退役受管工件；存在非受管同名文件时写入前失败。
- `--dry-run` / `--check` 零写入，且报告与真实 `apply` 规划一致。
- 浮动版本、远程来源缺 `integrity`、integrity 不符、路径穿越全部阻塞。
- 中英文规范、Adapter 矩阵与实现状态同步更新（Accepted 之后执行）。

## 未决问题

1. 受管安装目录的最终形态：专用受管目录，还是链入既有 `PATH` 目录
   （如 `~/.local/bin`）；Skill / Agent 内容如何稳定引用工件路径。
2. `github:` 来源取 release 资产还是仓库内工件路径。
3. 平台映射字段放 `CapabilityRef.config` 还是 Canonical 叶顶层字段。
4. Windows 工件（`.exe`、可执行位语义）的处理。
5. 同一 CLI 被多个 Preset 重复声明时的收敛规则（可复用 RFC-0006 的
   碰撞规划思路）。
