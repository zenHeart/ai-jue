# 一份预设在两个 Agent 上有什么不同？

在[团队预设](./creating-a-preset.md)旁准备一个有 `package.json` 的空白 CommonJS 项目。以下命令都在消费项目运行。先预览项目文件，保留现有配置的项目请在副本中试。

```bash
npm install -D ai-jue ai-jue-adapter-claude ai-jue-adapter-codex ../team
npm ls jue-preset-team
```

**`jue.config.js`**

```js
module.exports = {
  presets: ["team"],
  extensions: ["ai-jue-adapter-claude", "ai-jue-adapter-codex"]
}
```

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

## 对照预览，决定是否写入

| 团队要求 | Claude Code | Codex |
| --- | --- | --- |
| 项目指令 | `CLAUDE.md` | `AGENTS.md` |
| 规则 | `.claude/rules/evidence.md` | `AGENTS.md` → `Rule: evidence` |
| 命令 | `.claude/commands/handoff.md` | `.agents/skills/jue-command-handoff/SKILL.md` + `agents/openai.yaml` |
| 技能和清单 | `.claude/skills/review/` | `.agents/skills/review/` |
| 子 Agent | `.claude/agents/verifier.md` | `.codex/agents/verifier.toml` |
| 会话启动 Hook（`SessionStart`） | `.claude/settings.json` | `.codex/hooks.json` |
| 项目 MCP | `.mcp.json` → `handbook` | 提示降级，项目 MCP 保持原样 |

Codex 对规则、命令和 MCP 都提示 `degraded`。规则合入指令，命令变成需要显式调用的技能，项目里的手册服务没有随之交付。依赖该服务时请先停在预览，核对 [Codex 的作用域与插件格式](../agents/codex.md)。更换作用域需要另行确认。

## 验证更新

只在接受这些差异、审查过 Hook 和 MCP 之后执行。

先检查项目的 `.mcp.json` 中是否有同名的 `handbook`。Claude Code、WorkBuddy 和 Hermes 的项目配置会按服务名合并字段。WorkBuddy 和 Agy 的用户配置也会合并字段。从本地命令改为 HTTP 后，即使 `--check` 返回 0，新地址旁也可能留有旧的 `command` 和 `args`。遇到重名先停下，在副本中比较，给示例另选名称。

```bash
npx jue apply --adapter claude --adapter codex
npx jue apply --adapter claude --adapter codex --check
```

`--check` 返回 0 表示可写入的文件与预期一致。核对并移除来源和目标中的示例占位服务后，再开新会话，请两端分别复述交接规则，显式调用交接入口。工具连通和 Hook 执行要单独验证。

npm 默认链接本地目录。改动 `../team/rules/evidence.md` 再预览，预期只有 Claude 规则文件和 Codex 的 `AGENTS.md` 改变。如有偏差，先看 `npm ls` 和[项目覆盖](./presets.md#compose)。分发前在 `team/` 运行 `npm pack --ignore-scripts`，在另一个空项目将安装命令的 `../team` 换成生成的 `.tgz` 路径，重复验证。

如果只看到项目自身的要求，先核对预设源包的 [`ai.presets` 依赖列表](../reference/preset-manifest.md)。例如，团队预设引用基础预设时写成 `"presets": ["base"]`。修改源包后更新消费项目的依赖，再次预览。

## 改名后，菜单里为什么还有旧名称？ {#retained-skills}

把预设中的 `review` 改名为 `review-change` 或移除后，在使用预设的项目里完整预览。

```bash
npx jue apply --adapter claude --adapter codex --dry-run
```

先应用并核对新副本，再分别查看 `.claude/skills/review` 和 `.agents/skills/review`。检查通过时仍可能提示旧副本。共享目录要先保留，核对所有使用者，包括 Codex、Agy 和 Grok Build。

完整来源中仍有其他技能时，可以单独移走由 3.2.4 及后续版本写入专用目录、归属可核验且文件未改动的旧副本。预览时核对文件清单、作用域、提供方和本机备份位置。确认没有其他工具使用该目录后再授权。

```bash
npx jue apply --adapter claude --scope project --retire-skill review --dry-run
npx jue apply --adapter claude --scope project --retire-skill review --confirm-plan <digest>
npx jue apply --adapter claude --scope project --restore-skill review --dry-run
npx jue apply --adapter claude --scope project --restore-skill review --confirm-plan <restore-digest>
```

将占位符连同尖括号替换为各自预览输出的确认码。仅在撤销时执行后两行。个人副本全程使用 `--scope user`，保留原来的来源选项。重启 Agent，核对旧名称是否消失或恢复。旧版记录或移动受阻时保留原件，在独立工作区比较。[查看检查和恢复条件](../reference/cli/workflow.md#copy-ownership)。

### 移走旧命令或旧 MCP 服务 {#retained-outputs}

预设中的命令或 MCP 服务改名后，先完整应用来源，确认新名称可用。保留原配置、Adapter 和作用域。在预览中找到旧文件的相对路径或旧服务名，复制它旁边的输出 ID，确认其他工具也已切换。

```bash
npx jue apply --adapter claude --scope project --dry-run
npx jue apply --adapter claude --scope project --retire-output <id> --dry-run
npx jue apply --adapter claude --scope project --retire-output <id> --confirm-plan <digest> --check
npx jue apply --adapter claude --scope project --retire-output <id> --confirm-plan <digest>
```

替换包括尖括号在内的占位符。带确认码的检查在待执行时返回 `3`，执行后重跑返回 `0`。重启 Claude Code，核对命令列表或 MCP 设置。例如移走 `.mcp.json` 的 `team.v1` 后，`team.v2` 与其他设置仍在。撤销时，先核对将恢复的可执行配置，保持来源仍省略该项，再获取新的确认码。

```bash
npx jue apply --adapter claude --scope project --restore-output <id> --dry-run
npx jue apply --adapter claude --scope project --restore-output <id> --confirm-plan <restore-digest>
```

个人副本全程使用 `--scope user`。查看[可选范围、备份及冲突处理](../reference/cli/workflow.md#output-moves)。

### 两个 Agent 共用同一份技能时怎么更新？

Codex 和 Antigravity 可以读取同一个项目里的 `.agents/skills/`。安装两个 Adapter 后，在原项目里修改来源，一起预览、应用和检查。

```bash
npx jue apply --adapter codex --adapter agy --dry-run
npx jue apply --adapter codex --adapter agy
npx jue apply --adapter codex --adapter agy --check
```

首次用两个目标共同应用，内容相同时也会登记使用者。以后更新时带上两个目标。完整预览会提示保留的旧副本。还要核对 Grok Build 等外部使用者，共享副本继续保留原位。[查看 JSON 和文件归属](../reference/cli/workflow.md#copy-ownership)。

### Agy 停用一项共享技能，怎样让 Codex 继续更新？ {#detach}

先确认 Agy 和其他外部读取方已停用这份副本。保留原预设，若已经修改，请先在同一项目预览上次应用的版本。升级后用原来的两个 Adapter 共同应用一次该版本，记录写入方。用**留下的** Codex 预览，核对路径并复制 `antigravity` 旁的 ID。

```bash
npx jue apply --adapter codex --scope project --dry-run
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --dry-run
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --confirm-plan <digest> --check
npx jue apply --adapter codex --scope project --detach-consumer antigravity --shared-asset <id> --confirm-plan <digest>
```

用第二次预览的摘要替换 `<digest>`。确认前检查返回 `3`，确认后返回 `0`。仅改变本机登记，文件仍可被客户端发现。现在可以修改预设，单独用 Codex 应用。重新加入时，用两个目标共同应用当前来源并检查。若要让 WorkBuddy 停用一项共享 MCP 服务，保留 `--adapter claude`，选择 `--detach-consumer workbuddy`，按 `.mcp.json` 中完整的服务名匹配 ID。[限制和恢复](../reference/cli/workflow.md#detach)。

## 团队预设在私有仓库里，怎样交给同事？ {#private-preset}

把仓库地址交给 npm，把包名交给 Jue。以这里的 `jue-preset-team` 为例，仓库根目录是上面的团队包，消费项目已有 CLI 和适配器。先确认开发机或 CI 已有仓库读取权限，将下面的依赖合并到消费项目的 `package.json`。替换组织、仓库和完整提交 SHA。凭据留在本机或 CI 的授权环境。

使用消费端已有读取授权的协议。若用 `git+ssh`，先确认这台机器的 SSH 密钥有该仓库的读取权限。

```json
{
  "devDependencies": {
    "jue-preset-team": "git+https://github.com/ORG/REPO.git#COMMIT_SHA"
  }
}
```

**复用整套规范。** 先审阅来源和打包清单，运行 `npm install --ignore-scripts` 和 `npm ls jue-preset-team`。保留上面的 `presets: ["team"]`，按表格核对两个目标的预览。将依赖声明和锁文件一起提交。更换提交时同步更新锁文件。

**只借用手册连接。** 在另一个空项目中安装同一个包，将配置改成下面这份。版本取自已安装包的 `package.json`。用 `npx jue apply --adapter claude --dry-run` 确认只计划写入 `.mcp.json`，再应用并核对 `mcpServers.handbook`。示例地址只用于核对文件。

```js
module.exports = {
  extensions: ["ai-jue-adapter-claude"],
  capabilities: {
    handbook: { type: "mcp", source: "npm:jue-preset-team@1.0.0" }
  }
}
```

先用 `npm ls --depth=0 jue-preset-team` 核对项目直接依赖和版本。此处由 npm 锁文件记录摘要。给单项引用设置 `integrity` 会改走归档解析，缺少已安装的直接依赖时也可能通过 `npm pack` 查询配置的仓库。私有包无法确认时，先修复安装，或用 [`file:` 示例](./creating-a-preset.md)读取已授权的本地目录。

**CI 需要冻结重建。** 若 Git 依赖的锁记录缺少 `integrity`，请在已审阅的检出目录运行 `npm pack --ignore-scripts`，将归档放在获准共享的私有位置。让 CI 在同一路径取得相同归档。消费项目用 `npm install -D --ignore-scripts ./vendor/jue-preset-team-1.0.0.tgz` 替换 Git 依赖，确认锁文件含摘要，提交配置及依赖变更后按[冻结重建](../reference/cli/capability.md)验证。

[npm 的 Git 依赖语法](https://docs.npmjs.com/cli/v10/configuring-npm/package-json/#git-urls-as-dependencies)核对于 2026-12-22。

## 两个 Agent 都要写 AGENTS.md 怎么办？ {#shared-instructions}

Codex 会把规则放进 `AGENTS.md`，Agy 和 OpenClaw 可能只需要其中的项目指令。若你还安装并声明了 Agy 适配器，用 `npx jue apply --adapter codex --adapter antigravity --dry-run` 检查这份示例。看到两个目标和同一路径的冲突提示时，先保留原件。即使上一次只写过其中一端，反复切换写入也可能让另一端失去规则。

两端都需要的交接要求可以写进预设的 `AGENTS.md`，在示例副本中移去单独的 `rules/evidence.md`，再联合预览。需要保留不同规则时，给两个目标使用独立工作区。

直接转换也要检查原件。比如 Agy 的 `.agents/rules/evidence.md` 包含独立规则，先运行 `npx jue apply --from antigravity --adapter codex --dry-run`。如果 Codex 需要把规则写回 Agy 读取的 `AGENTS.md`，Jue 会报告冲突并保留整批文件。即使根目录还没有这份文件，Agy 下次也会读取它。需要分开维护时，先把规则整理到团队预设，再在另一个项目中应用给 Codex。
