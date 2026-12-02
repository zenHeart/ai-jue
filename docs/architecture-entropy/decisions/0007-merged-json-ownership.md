# ADR-0007：mergedJson 托管键替换与 whole-file 深合并

> 状态：Accepted
> 日期：2026-12-02

## 背景

`mergedJsonFile` 对所有 JSON 映射统一深合并。带 `key` 的映射因此无法删除 Canonical 中已消失的 hook/MCP 条目，旧原生键会在下次 read 时重新进入 Canonical。

## 决策

- 声明 `key` 时，该键对应子树是权威托管内容；写入时整体替换，值为 `undefined` 时删除该键。
- 文件其他顶层键保持原样。
- 未声明 `key` 时，保留 whole-file 深合并语义。
- 缺文件时以空对象为基线；已有 `null`、数组或标量根值明确失败，不覆盖用户文件。
- `ownership: merged-keys` 覆盖上述两种 JSON 模式，具体语义由 mapping 声明决定。

## 结果

Canonical 删除可以收敛到原生 JSON，未托管顶层字段仍保留；whole-file 映射行为不变。
