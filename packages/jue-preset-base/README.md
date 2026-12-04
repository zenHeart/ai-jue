# jue-preset-base

> 面向日常开发场景的 ai-jue 预设：先复制 Prompt 就能用，需要时再安装到项目。

Part of the [ai-jue](https://github.com/zenHeart/ai-jue) monorepo.

[English](README.en.md) | **简体中文**

## 先复制这段 Prompt

打开项目目录，使用能读取项目文件的编程 Agent，复制下面内容，并把方括号换成你的任务：

```text
你是我的工程协作助手。先阅读当前项目，复述我的目标，然后给出最小计划、影响范围和验证方式。确认方向后小步实现，保持现有行为兼容，最后只报告实际执行过的测试、构建和未验证项。

我的任务是：[描述任务]
```

常见场景：

- 实现功能：要求先给影响范围和验证方案。
- 修复缺陷：要求先复现、定位根因并补回归测试。
- 代码审查：要求按严重程度给出文件、行号和证据。
- 理解项目：要求按用户请求到数据流解释主流程。

完整场景见[提示词上手](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/guide/start-with-a-prompt.md)。

## 项目级安装

需要每次打开项目都自动带上这套工作流时，再安装：

```bash
npm install -D ai-jue jue-preset-base ai-jue-adapter-claude
```

```js
// ai.config.js
module.exports = {
  presets: ['base'],
  extensions: ['ai-jue-adapter-claude'],
  targets: {
    claude: { artifact: 'project' }
  }
}
```

```bash
npx jue apply
```

## 包含能力

- `ai-jue` Skill：从目标确认到验证交付的统一协作流程。
- `jue-extract` Skill：盘点、脱敏并把现有 Agent 资产抽离到 `.ai/`。
- `jue-sync-local` Skill：跨 Agent、跨项目或用户空间预览、应用和验证。
- `jue-sync-remote` Skill：隐私检查、Git 同步与新设备冻结恢复。
- 九个高频命令：`impl`、`fix`、`review`、`refactor`、`explain`、`test`、`doc`、`optimize`、`security`。
- 内容默认使用英文；在项目配置中设置 `language: 'zh'` 可切换中文。

## 双语约定

- `AGENTS.md` 与 `AGENTS.en.md` 语义对齐。
- 命令使用 `prompt.md` 与 `prompt.en.md`。
- Skill 使用 `SKILL.md` 与 `SKILL.en.md`。

## License

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
