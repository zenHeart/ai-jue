# 项目配置

`jue.config.js` 可按需创建。默认工作区是 Git 工作树根，Git 之外取当前目录。`--config` 选择其他来源目录或其中的配置文件，写入范围仍为获准的工作区或个人目录。加载前先审阅 JavaScript。ES 模块项目使用 `export default`。

从 JSON 迁移设置时，先核对字段，再按下例从 `jue.config.js` 导出对象。若只有其他后缀的 `jue.config.*` 文件，Jue 会停止加载项目配置。两者并存时，以 `jue.config.js` 为准。

```js
module.exports = {
  presets: ["base", "team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"],
  skills: { review: { prompt: "Check tests. Read references/team.md." } }
}
```

每个预设先读递归依赖，再按声明顺序组合 `presets`。接着读取显式 `capabilities`、项目 `.agents/` 原创资产、根 `AGENTS.md` 用户正文，最后应用 `jue.config.js` 内联字段。对象按键合并，标量和数组取后者，通用指令按序追加。内联正文覆盖会保留继承的附件。独立来源同名且内容不同，先选择维护位置。

当目标直接读取同一份根 `AGENTS.md` 时，用户正文保留在原位，管理区只写预设和内联指令。移除最后一项指令来源后，下一次完整应用会移除管理区，逐字保留区外正文。其他目标接收组合后的指令。

## 作用域与本机数据

- `extensions` 列出信任的包。`targets` 按适配器指定 `enabled`、`artifact`、`scope` 和 `onUnsupported`。`--scope` 优先于目标声明。`tools` 放目标专属配置。
- `runtimeDir` 指定项目内相对路径，默认 `.ai-jue`。`JUE_HOME` 指定个人绝对路径，默认 `~/.ai-jue`。请选择分离的空目录，排除在 Git 和发布包之外。
- 原创技能维护在 `.agents/skills/<id>/`。生成副本依靠本机记录识别。已有文件等价时保留原归属。本机修改需先比较。

无显式目标且未选中来源时，`init` 依据发行组合的默认目标列表生成 `targets`，可用 Adapter 仍保留在 `extensions`。默认推荐并不证明任意预设兼容。使用 `--adapter` 显式选择其他目标，不支持的资产仍按原有规则报错。

[Preset](preset-manifest.md) · [Capability](../specs/capability-source.md) · [CLI](cli/workflow.md)

## 项目中的 Git 排除

项目运行目录通过内部 `.gitignore` 排除。在有独立 `.git` 目录的普通工作树里，写入生成技能后，Jue 只将本次管理的文件路径追加到本机 Git 排除文件，保留已有规则。关联工作树共用 Git 元数据，需自行核对排除规则。

用 `jue inspect --diagnostics` 检查受跟踪的运行记录和被忽略的共享文件。根据列出的路径区分生成副本与原创资产。提交前核对 `git status --ignored`。

## Grok Build 共享技能

安装基础技能、按名称复用技能和个人同步时可选 `--adapter grok`。使用已安装的 Codex Adapter 生成一份共享的 Agent Skills 文件，分别在各客户端检查发现结果。Grok 专用目录中已有同名技能时先比较两份内容。
