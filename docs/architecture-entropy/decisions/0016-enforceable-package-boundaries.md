# ADR-0016：跨包架构边界由 AST 测试强制执行

> 状态：Accepted
> 日期：2026-12-02

## 背景

Core、CLI 与 Adapter 的依赖方向此前只靠文档约束，循环依赖和具体目标表可能重新进入代码。

## 决策

- 使用 TypeScript AST 检查静态导入、动态 import、require 与 import-equals。
- Core 不得依赖 CLI 或 Adapter；Adapter 不得依赖 CLI 或其他 Adapter。
- CLI 相对或绝对导入不得越过 CLI 包边界。
- CLI 不得恢复 Adapter 别名、指示器或具体目标表；安装策略、生成式 bootstrap 与 legacy format 规则只豁免精确字面量。
- legacy format 目标集合和导入方被快照冻结，A-011 删除时同步移除例外。

## 结果

架构边界成为 Vitest 门禁，注释不误报，改名表和嵌套表不能绕过检查。
