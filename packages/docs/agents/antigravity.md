# Antigravity / Agy

在项目和个人目录中发现同名技能时，先用 `jue inspect --assets --adapter agy` 核对 `locations`，再在目标客户端核对实际来源。迁移后，按 `SKILL.md` 中的相对路径检查 `references/`、`assets/` 和 `scripts/`。Jue 按内容比较附件，脚本的执行权限由目标环境管理。先审查脚本，再从技能目录用对应解释器运行，例如 `node scripts/check.js`。

项目的 `.agents/rules/*.md` 和 `.agents/agents/*.md` 也能作为项目原件。Jue 为新生成的文件记录本机基线，更新预设时核对原件与生成文件。遇到本地修改时先比较。没有基线的旧文件请保留，先在空项目或用独立的 [配置来源](../guide/configuration-guide.md) 对照预览。

手写或用 `jue init --from claude` 提取的项目原件可以就地转换。预览时检查同一文件新增的 Agy 元数据，例如规则的 `trigger`。应用后仍可编辑原件。若内联配置也定义了同名项，或输出目录另有同名文件，请先分开来源。

**收录成功，预览却提示 `review` 冲突。** Agy 把命令和技能都写到 `.agents/skills/<name>/SKILL.md`。基础预设 `base` 带有 `review` 命令。再组合[团队预设](../guide/creating-a-preset.md)或收录同名技能时，Jue 会在写入前停止。先保留两份原件。

- 在全新项目只试用收录的资产时，省略生成的 `jue.config.js` 中的 `presets: ["base"],` 一行，保留适配器设置。这样会一并排除 `base` 的**全部资产**。
- 要保留两个入口，编写团队技能时为它选择与命令不同的名字，保持技能目录、`name` 和引用一致。用 `npx jue apply --adapter antigravity --dry-run` 核对两个路径，再写入。

使用 `antigravity` 适配器可以把同一份预设应用到项目、个人配置或 Agy 插件。项目组件写入 `.agents/`，个人组件写入 `~/.gemini/config/`，插件组件与 `plugin.json` 放在同一目录。

## 应用到项目

在配置了 Jue 预设的项目根目录运行以下命令。先查看将要写入的文件，再应用修改。

```bash
npm install -D ai-jue ai-jue-adapter-antigravity
npx jue apply --adapter antigravity --dry-run
npx jue apply --adapter antigravity
```

要预览个人配置，运行 `npx jue apply --adapter antigravity --scope user --dry-run`。确认路径后，去掉 `--dry-run` 即可写入。

| 预设能力 | Agy 使用的文件 |
| --- | --- |
| context | 项目根目录下的 `AGENTS.md`，个人上下文写入 `~/.gemini/AGENTS.md` |
| rules | `rules/*.md`，使用 frontmatter 的 `trigger` 字段 |
| commands | 转为 `skills/<name>/SKILL.md`，在 Agy 中作为技能使用 |
| skills | `skills/<name>/SKILL.md` |
| agents | `agents/<name>.md` |
| hooks | `hooks.json` 中按事件命名的分组 |
| mcp | `mcp_config.json` 中的 `mcpServers` |

把[团队预设](../guide/creating-a-preset.md)打成插件时，将项目指令 `AGENTS.md` 留在项目。Agy 1.6.2 根据 `url` 识别 HTTP，根据 `command` 识别 stdio（2026-12-22 严格校验）。适配器写入时省去对应的 `type`。已有目录可能保留旧字段，升级时请在新空目录生成插件，对照两个版本的服务名、地址和本地选项，再运行下方严格校验。

MCP 服务在本地命令和 HTTP 之间切换时，先预览。若选中的服务合并后同时含有 `url` 和 `command`、`args`、`env` 中的任一项，适配器会在写入前停止。空数组和空对象也会触发检查。核对来源和 `mcp_config.json` 里的同名项。需要保留两者时另选服务名，或先备份文件，人工核对并调整字段后再试。

项目和用户配置的自动确认状态均为 `unconfirmed`。在 Antigravity 桌面端重新加载工作区，打开技能菜单，核对名称和描述，再调用技能并检查附件中的示例内容。用户级技能还应在另一个空项目中可见。MCP 凭据使用运行时变量引用，例如 `${AGY_TOKEN}`。

## 生成插件并在 Agy 中安装

新建空目录 `asset-repo`，在其中运行 `npm init -y` 和 `npm install -D ai-jue ai-jue-adapter-antigravity`。把以下示例保存为 `jue.config.js`。

```js
module.exports = {
  extensions: ["ai-jue-adapter-antigravity"],
  skills: {
    review: { name: "review", description: "Identify the installed Jue plugin skill.", prompt: "Return jue-plugin-marker." }
  },
  tools: {
    antigravity: { pluginManifest: { name: "my-jue-plugin", version: "0.1.0" } }
  }
}
```

在旁边新建独立的输出目录。Jue 写入最近的 Git 根目录，`--config` 指定资产来源。检查预览中的目标是否为 `jue-plugin`，并且只创建 `plugin.json` 和 `skills/review/SKILL.md`。

```bash
mkdir ../jue-plugin
cd ../jue-plugin
git init
../asset-repo/node_modules/.bin/jue apply --adapter antigravity --config ../asset-repo --artifact plugin --dry-run
```

确认后再写入。适配器在临时用户目录中运行 Agy 严格校验。找不到 `agy` 时，状态为 `unconfirmed`。校验失败时，状态为 `failed`，生成的文件仍在输出目录。请先在本机运行下面的校验命令查看详情，修正后再安装。安装插件会更新你的个人 Agy 配置。

```bash
../asset-repo/node_modules/.bin/jue apply --adapter antigravity --config ../asset-repo --artifact plugin
agy plugin validate --strict --json .
agy plugin install .
agy plugin list --json
```

检查列表中是否有 `my-jue-plugin`、版本 `0.1.0`、`enabled: true` 和技能 `review`。要验证调用效果，在新会话中选择该插件的 `review` 技能，核对回复是否包含 `jue-plugin-marker`。包含 MCP 服务时，插件和服务都用短名称，为工具名留出空间。如果严格校验提示前缀过长，缩短插件名或服务名后重新校验。

## 技能改名或移除后如何核对

`jue apply --check` 检查本次选中的输出。检查通过后仍需核对[保留的旧副本](../guide/local-preset-development.md#retained-skills)。

1. 备份来源、目标和附件。在 `.agents/skills/` 和 `~/.gemini/config/skills/` 中分别查找新旧名称。处理副本前，先确认还有哪些工具读取项目目录。
2. 遇到附件清单冲突时，先恢复来源中缺少的附件，再预览。要试用精简后的内容，可在独立的空 Git 仓库中生成。
3. 每次打包插件都用新的空输出目录。安装前逐项核对 `skills/` 下的名称，安装后对照 `agy plugin list --json` 返回的完整 `skills` 清单。新旧名称同时存在时，严格校验也可能通过。
4. 重新加载桌面工作区，查看菜单并调用新技能。如果旧名称仍在，先定位来源再分享。

## 官方文档

- [Customization discovery](https://antigravity.google/docs/customization-discovery/)
- [Rules](https://antigravity.google/docs/rules/)
- [Skills](https://antigravity.google/docs/skills/)
- [Hooks](https://antigravity.google/docs/hooks/)
- [Build plugins](https://antigravity.google/docs/build-plugins)
