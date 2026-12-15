# 核心工作流

[Jue 2.7.0](../../guide/start-with-a-prompt.md)提供按名称收录、安装和发现。`init --from claude --skill NAME` 默认读取项目，`--scope user` 改为读取用户技能，`--destination user` 把来源保存到个人目录。`apply --base-skills --adapter codex --scope user` 安装基础预设中的技能。`init --sync-tools git|github` 准备缺失的同步依赖。用 `--dry-run` 预览。

## `jue init`

`jue init` 交互式创建最小 `ai.config.js`，并按项目模块格式生成 `export default`
或 `module.exports =`。它依次询问：是否创建配置文件、使用哪个 preset（默认
`base`）、是否安装 preset、是否创建 `.ai/` 目录结构。

`--from <adapter>` 从现有 Agent 资产抽离 Canonical 内容到 `.ai/`；`--dry-run`
预览写入，`--yes` 接受非交互默认值，`--adapter` 指定要写入配置的目标 Adapter。
已有配置时跳过创建，只输出警告，不会静默覆盖。

```bash
jue init
jue init --from claude --dry-run --yes
jue init --from cursor --adapter codex --dry-run
```

项目预览报告文件数与冲突。对 Claude Code 和 Codex，`jue init --from claude --scope user --dry-run` 列出用户技能名称，追加 `--skill review` 预览该技能的文件与冲突。

## `jue apply`

`jue apply --skill NAME --adapter codex --dry-run` 仅规划选中的技能和附件，重复 `--skill` 可选多个。显式选择 Claude Code 或 Codex，默认范围是项目。遇到不同内容的既有文件先比较，再人工合并。

`apply --from claude --adapter codex` 直接转换来源资产。要加载预设和 `.ai/`，使用 `apply --adapter codex`。

把 Canonical DSL 收敛为目标 Agent Artifact：

```bash
jue apply [--from <adapter>] [--config <path>] [--watch] \
          [--adapter <name>...] [--all] [--frozen] [--skip-unsupported] \
          [--dry-run | --check] [--scope <project|user>] \
          [--artifact <kind> | --artifact-kind <kind>]
```

| 选项 | 说明 |
| --- | --- |
| `--from <adapter>` | 直接从现有 Agent 资产抽取 Canonical 内容并应用到目标；无需预先创建配置 |
| `--config <path>` | 从指定配置文件或资产仓库目录加载配置；Artifact 仍写入当前项目或用户根 |
| `--watch`, `-w` | 监听配置与 `.ai/` 变更，变更后重新执行 apply |
| `--skip-unsupported` | 剥离当前目标声明为不支持的非空能力并继续；默认失败 |
| `--adapter <name>...` | 指定目标 Adapter，可多次传入；接受包名、Adapter metadata 别名和 `package#adapterId` 多 Adapter 选择 |
| `--all`, `-a` | 应用配置中的全部可用目标 |
| `--frozen` | 要求 Capability Source 引用不可变，并校验 Extension-owned Capability 的 lock identity |
| `--dry-run` | 预览变更，不写入；unsupported capability 退出 2 |
| `--check` | 检查配置、漂移、授权与目标确认，不写入 |
| `--scope <project\|user>` | 选择 Artifact 安装边界；优先于 `targets.<adapter>.scope`，默认 `project` |
| `--artifact <kind>`, `--artifact-kind <kind>` | 指定 Artifact kind：`project`、`workspace`、`plugin`、`compatible-bundle`、`skill-plugin`，依 adapter 支持范围而定 |

一次执行内部完成：读取并校验配置，转换为 Canonical DSL，解析 plugin manifest，由 adapter 的 `write()` 计算变更，再按模式处理。任何阶段失败都不得报告成功。

| 模式 | 是否写入 | 用途 |
| --- | --- | --- |
| 默认 | 是 | 原子应用变更 |
| `--dry-run` | 否 | 预览 Artifact 变化，恒退出 0 |
| `--check` | 否 | CI 中检查配置、漂移与授权；目标已收敛时执行只读确认，确认不可用时警告，确认失败时非零退出 |

`--dry-run` 与 `--check` 要求配置和 Adapter 已存在，不触发初始化或安装，也不更新
`ai-jue.lock` 或持久 Capability cache。精确固定且已缓存的远程 Capability 可直接
读取；未缓存的远程 Capability 明确失败并提示先执行正式 apply。两种模式对配置根
与 Artifact 根都保持零写入。Adapter discovery 先只读取包名，不执行入口；只有
`extensions`、启用的 `targets`、显式 `--adapter` 或 `--all` 选择的包才进入受信
catalog。已安装 Adapter 的 footprint 来自 `metadata.discovery`；缺失内置包的
安装快照由内置 metadata 生成并校验。每个 Adapter 在调用 writer 前输出唯一的已解析目标行：

```text
adapter=<id> scope=<project|user> root=<absolute path> artifact=<kind>
```

正式 apply 原子写入后调用 Adapter 的目标原生确认路径。`confirmed` 报告确认成功；
`unconfirmed` 明确报告缺少原生确认路径但不把写入回滚；`failed` 以退出码 1 失败。
同一状态语义适用于已收敛的 `--check`：`unconfirmed` 不改变文件收敛检查的退出码，
`failed` 退出 1。
apply 不要求交互授权确认，预览与 CI 校验使用 `--dry-run` 与 `--check`。user scope
仍从当前项目解析配置，但将 Artifact 写入目标 Agent 的用户原生路径。user scope
必须通过 `--adapter`、`--all` 或 `targets` 明确选择 Adapter，不使用项目 footprint
作为用户目录授权。拼写错误的 `--adpater` 仍被接受并显示警告。

退出码：无变更或已应用 0，待定或漂移冲突 3，未授权 4，回滚或原生确认失败 1。
Adapter Core peer range 缺失、非法或不兼容，Adapter 不支持所选 scope，Canonical 包含
Adapter 声明为 `unsupported` 的非空能力，或 user scope 与 Plugin 类 Artifact 组合时
默认退出码 2；这些错误均发生在 Adapter 写入前。显式 `--skip-unsupported` 或
`targets.<adapter>.onUnsupported: "skip"` 只跳过静态不支持能力，其余错误仍失败。

## `jue inspect`

`jue inspect --assets [--adapter codex] [--sessions]` 只读返回本地资产清单，选填当前 Agent 和会话分析。详见[发现资产](../../guide/discover-assets.md)。

只读解释 Jue 解析到的事实：

```bash
jue inspect [--extension <id>] [--adapter <id>] [--config <path>] [--diagnostics]
```

`--diagnostics` 扫描当前项目的 `.claude/skills`、`.cursor/skills`、`.codex/skills` 与 `.agents/skills`，报告破损、降级、仓库内和仓库外的 Skill 链接模式（RFC-0004）。`--extension <id>` 指定要检查的 Extension 包。两者同时给出时，先打印链接 finding，再打印 Extension 诊断。未指定任一选项时输出一条警告并结束。

`--extension` 与 `--diagnostics` 一起使用时，还报告 Extension 的 npm 解析问题、其声明 adapter 的能力支持级别，以及当前项目 apply 的就绪状态（待定变更、漂移冲突、未授权变更计数）。就绪检查使用与 apply 相同的 scope、Artifact root 和 Artifact kind。链接 finding 打印后退出码仍为 0。该命令不写配置、cache、lock 或 Artifact。

`--config <path>` 让 readiness 检查从外部资产仓库加载配置、Preset、Capability 与 lock，
同时继续扫描当前项目的 Skill 链接。

一个 Extension 包含多个 Adapter 时，`jue apply` 使用 `package#adapterId` 选择目标，
`jue inspect --extension <package> --adapter <adapterId> --diagnostics` 使用同一 identity
检查对应 Adapter 的就绪状态。

## JSON 输出

没有统一的 `--json` 选项。唯一带 `--json` 的是 `jue check`（检查预设安装版本），
输出预设清单 JSON 到 stdout。private、workspace、`file:` 与 `link:` Preset 标记为
`skipped: true`，不查询 Registry：

```json
{
  "presets": [
    {
      "preset": "base",
      "packageName": "jue-preset-base",
      "installedVersion": "1.0.0",
      "latestVersion": "1.1.0",
      "hasUpdate": true
    }
  ]
}
```

每个条目包含 `preset`、`packageName`、`installedVersion`（无法解析时为 `"unknown"`）、`latestVersion`、`hasUpdate`。npm 查询失败的条目不含版本字段，只含 `preset`、`packageName` 和 `error`。

## 个人技能同步

使用 `init --sync-repo` 绑定本设备，`apply --sync` 接收，`inspect --sync --diagnostics` 读取本机状态。发布、冲突处理与恢复命令见[跨设备同步](../../guide/cross-device-sync.md)。
