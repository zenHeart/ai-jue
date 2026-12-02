# ADR-0008：扁平 Markdown 能力孤儿清理

> 状态：Accepted
> 日期：2026-12-02

## 背景

`directoryPerItem` 会为 Canonical 已消失的条目生成 delete，`flatMarkdownDirectory` 只写当前条目。rules、commands、agents 因此会在重命名或删除后残留，并在下次 read 时重新进入 Canonical。

## 决策

- `flatMarkdownDirectory.write()` 扫描 `read()` 能识别的直接 `.md` 子文件。
- Canonical 不存在的条目生成带 `beforeHash` 的 delete。
- 非 Markdown 文件和目录保持不动。
- Canonical 声明名称继续执行严格单段校验。
- 文件系统已识别名称不再重复应用 Canonical 输入校验，确保 `.md` 等边界文件也能清理。

## 结果

扁平 Markdown 能力与目录式能力具有一致的删除收敛语义，二次 apply 保持零差异。
