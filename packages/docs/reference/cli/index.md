# CLI Reference

从[资产发现](../../guide/discover-assets.md)开始。直接适配使用 `--from`，组合预设使用项目配置。

## 核心命令

| 命令 | 用途 | 默认副作用 |
| --- | --- | --- |
| [`jue init`](workflow.md#jue-init) | 创建最小项目配置 | 写项目配置 |
| [`jue apply`](workflow.md#jue-apply) | 计算差异、生成 Artifact | 写入变更 |
| [`jue inspect`](workflow.md#jue-inspect) | 检查技能链接、适配器就绪状态或同步状态 | 只读 |

`apply` 同时完成校验、比较和写入：

- 预览：`jue apply --dry-run`
- CI 检查：`jue apply --check`
- 用户级安装：`jue apply --adapter claude --scope user`
- 深度诊断：`jue inspect --diagnostics`

## 作者命令

资源命令只面向创建 Preset 或 Extension 的作者，不进入普通用户核心工作流：

| 命令域 | 子命令 |
| --- | --- |
| [`jue capability`](capability.md) | `update` |
| [npm](preset.md) | `ls`, `pack --dry-run` |
| [`jue extension`](extension.md) | `validate` |

## 全局选项

| 选项 | 含义 |
| --- | --- |
| `--lang`（alias `-l`） | 运行时语言覆盖（如 en、zh） |
| `--verbose`（alias `-v`） | 输出 Adapter 决策与详细日志 |

## 退出码

| 退出码 | 含义 |
| --- | --- |
| `0` | 成功，或 `--check` 确认无需变更 |
| `1` | 配置校验失败、内部错误，或 apply 回滚 |
| `2` | Artifact kind 或 scope 不受支持 |
| `3` | 存在待写入变更、漂移、所有权或写入冲突 |
| `4` | 所需动作未获授权 |

当前实现与目标合同的差距见
[实现状态](../../developer/implementation-status.md)。
