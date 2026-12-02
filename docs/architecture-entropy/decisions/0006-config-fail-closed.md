# ADR-0006：配置加载 fail closed

> 状态：Accepted
> 日期：2026-12-02

## 背景

`loadConfig()` 曾把搜索、解析和 schema 校验错误吞成空配置，坏配置可能继续进入默认 Preset 和 Apply。校验失败还在库函数内调用 `process.exit`，破坏可组合性。

## 决策

- 只有未找到配置时返回 `{}`。
- 搜索错误、配置函数错误和 schema 校验错误统一抛出 `ConfigError`。
- 用户可见消息只包含安全错误类别、文件路径和数字位置；原始异常保留在 `cause`。
- CLI 边界统一设置非零退出码。
- `inspect` 不吞配置错误；`apply --watch` 初次失败不创建 watcher。
- watch 清理保留当前 `process.exitCode`。

## 结果

坏配置不会静默降级为空配置，也不会继续生成 Artifact。错误诊断保留可程序化追踪的 `cause`，同时避免回显敏感配置值。
