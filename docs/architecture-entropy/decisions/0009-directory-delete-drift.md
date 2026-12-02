# ADR-0009：目录删除漂移防护

> 状态：Accepted
> 日期：2026-12-02

## 背景

目录 delete 的 `beforeHash` 恒为 `null`，Core 对目录的 `currentHash` 也返回 `null`。计划生成后目录内容被修改，执行器仍会递归删除最新内容。

## 决策

- 新增确定性 `hashArtifactDirectory()`。
- 文件路径、文件字节、空目录、symlink 目标均参与 hash。
- 可变长字段使用长度前缀和 NUL 分隔，避免序列化歧义。
- symlink 目标以 Buffer 读取，保留原始字节。
- 根 symlink 在 realpath 前单独参与 hash。
- FIFO、socket 等特殊文件 fail closed，不进入通用读取。
- `currentHash()` 对目录使用 tree hash，对 symlink 使用原始目标字节 hash。
- `directoryPerItem` 删除必须携带非空 tree hash。

## 结果

目录删除计划能够检测嵌套内容、名称、类型和链接目标漂移；冲突时整批零写入。
