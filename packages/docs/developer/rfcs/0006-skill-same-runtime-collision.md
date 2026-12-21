# RFC-0006：同一运行时的 Skill 碰撞规划

> 状态：Proposed
> 关联：[Issue #31](https://github.com/zenHeart/ai-jue/issues/31)、
> [Issue #30](https://github.com/zenHeart/ai-jue/issues/30)、
> [RFC-0005](0005-directory-per-item-prune.md)

## 背景

团队在项目中分享了 review 技能，成员个人目录里也有同名技能。如果菜单中出现两项，
Agent 最终会读哪份清单？两个客户端写入同一文件时，还需要明确谁负责更新这份文件。

在 Jue 3.1.2 中，`metadata.skillRoots` 声明 Adapter 的写入位置。
`planSkillReceipts` 校验受管技能及其附件。个人同步把 Grok 和 Codex 共用的文件
归到同一事务键。这些检查能说明写入归属。判断菜单中会出现哪些条目，还需要对应
运行时和版本的加载证据。

## 目标

1. 由 Adapter 提供已核验的发现根与优先级证据。
2. 由 Core 在写入前规划同一运行时的碰撞：相同内容收敛到一处，不同内容失败。
3. 复用现有 Capability、Adapter、ArtifactChange、dry-run / check。

## 非目标

- 第七个公共概念。
- 强迫所有 Agent 共用一个物理目录。
- 把不同运行时的副本当成重复。
- 仅因同名删除用户或第三方 Skill。
- 在 #30 落地前发明 Antigravity 优先级。

## 候选方案

1. **Adapter 发现证据 + Core 规划**（采用）：发现根与优先级留在 Adapter
   方法；Core 比较身份、授权、哈希并生成 ArtifactChange。
2. 新增“Discovery Root”公共概念：六概念已能表达，无需第七个。
3. 只在各 Adapter 内各自去重：同一运行时跨根规则会分叉。

## 决策

采用方案 1。公开 Extension API 若需新增发现根字段，必须先把本 RFC 推到
Accepted。当前状态是 Proposed，不得当已接受合同实现。

核验过的事实（2026-08-27）：

- Codex 扫描 CWD 至仓库祖先的 `.agents/skills` 与用户 `.agents/skills`。
- Claude Code 保留官方项目 / 个人 / Plugin 命名空间优先级。
- Antigravity 工作区与用户根的同名规则未核验，实现跟随 #30。

## 详细合同

第一次写入前，按本次变更完成后将存在的文件规划。

1. 按授权根目录和相对路径归并写入。同一物理文件的相同写入合并一次。即使来自不同
   客户端，写入内容不同也要阻止整批执行。保留作用域边界，拒绝越界链接。
2. 在已核验的同一运行时和命名空间内，按 frontmatter 中规范化的 `name` 分组。
   单独比较完整技能包，包括 `SKILL.md`、按相对路径排序的所有嵌套附件及其文件内容。
   即便提示词相同，清单内容变化也要识别。
3. 相同的受管技能仅在优先级有证据时选择一处。退役另一处前，必须核对归属回执和
   当前内容，并走 [RFC-0005](0005-directory-per-item-prune.md) 的可恢复删除流程。
   发现本地修改就保留原件，在写入前失败。优先级待核验时报告 `unconfirmed`，跳过清理。
4. 保留未受管副本，维持原归属。若相同副本已满足请求，显示其作用域并跳过多余写入。
   对仍然存在的重复项明确提示。同名内容冲突阻止整批执行。
5. `--dry-run`、`--check` 和实际写入共用规划。前两者保持文件和回执不变。
   提交前重新检查输入，文件与回执共同提交，失败时同步回滚。

## 安全

诊断只含脱敏路径、规范化名字与计数。Skill 正文、凭据形态值和本机绝对用户
路径不进入 finding、fixture 或 issue。

## 兼容 / 迁移

单一且无歧义的目标保持现有 apply 行为。
Extension API 若增加发现根声明，属于 Accepted 之后的兼容说明。

## 验收标准

- 两个客户端指向同一文件，内容相同只写一次。仅 `references/nested/check.md`
  不同时，所有目标和回执均保持原样。
- 预览后新增的本地修改得以保留。退役中途失败恢复全部原件和回执。成功后再次执行无差异。
- 中性 fixture：同一 Skill 对同一运行时从两个根可见。
- 相同受管重复只规划一处；内容冲突在执行 ArtifactChange 前失败。
- 未受管、目标自有、内置和命名空间 Plugin Skill 不被删除或静默覆盖。
- Codex 覆盖 CWD、仓库祖先和用户 `.agents/skills`。
- Claude 覆盖已文档化的优先级与 Plugin 命名空间。
- Antigravity 覆盖在 #30 落地之后补测。
- 中英文 Architecture、Extension API、Adapter 矩阵与实现状态记录核验日期。

## 未决问题

1. 是否由 Adapter 按当前作用域动态返回已核验的发现位置，保留 `skillRoots` 表示写入布局？
   建议仅检查已授权位置，未知位置保留未核验状态。
2. 即使受管副本完全相同，退役是否仍需预览后明确确认？建议要求确认并提供恢复路径。
3. 在 [Issue #30](https://github.com/zenHeart/ai-jue/issues/30) 中分别核验 Agy CLI 和桌面端。
   仅有插件校验时，菜单优先级仍待核验。
