# ADR-0015：Adapter 发现与选择由 metadata 驱动

> 状态：Accepted
> 日期：2026-12-02

## 背景

CLI 维护 Adapter 别名、发现线索和已知包表，导致官方与第三方 Adapter 需要修改 Host 才能被识别，也容易在信任边界之外提前执行包入口。

## 决策

- `AdapterCatalog` 是包发现、metadata 别名、`package#adapterId`、footprint 和本地路径身份的统一入口。
- 先读包名，再仅导入 `extensions`、`targets`、显式 `--adapter` 或 `--all` 选择的包。
- 已安装 Adapter 使用 `metadata.discovery`；缺失官方包的 footprint 安装快照由内置 metadata 生成并做 parity 测试。
- 保留单个 `claude-code` 兼容别名，退役时删除。
- 自动安装白名单继续作为Host策略，与发现 metadata 分离。

## 结果

第三方 Adapter 可进入同一发现流程；未选择包不执行；本地路径不会被同名 npm 包遮蔽；缺失内置包的 footprint 安装行为保留。
