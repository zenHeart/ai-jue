# jue-preset-base

> A scenario-first ai-jue Preset: copy a Prompt to start, then install it into a project when you need persistent workflows.

Part of the [ai-jue](https://github.com/zenHeart/ai-jue) monorepo.

**English** | [简体中文](README.md)

## Copy this Prompt

Open the project directory in a coding Agent that can read project files, copy the text below, and replace the bracketed task:

```text
You are my engineering collaborator. Read the current project, restate my goal, then give me a minimal plan, affected scope, and verification approach. After I confirm the direction, implement in small steps, preserve existing behavior, and report only tests, builds, and unverified items that actually ran.

My task is: [describe the task]
```

Common scenarios:

- **Implement a feature:** ask for affected files and a verification plan first.
- **Fix a defect:** require reproduction, root-cause analysis, and a regression test.
- **Review code:** require severity-ranked findings with file, line, and evidence.
- **Understand a project:** ask for a trace from user request through data flow.

See [Start with a Prompt](https://github.com/zenHeart/ai-jue/blob/main/packages/docs/en/guide/start-with-a-prompt.md) for complete examples.

## Project-level setup

Install the Preset when every project session should start with the same workflow:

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

## Included capabilities

- `ai-jue` Skill: one collaboration workflow from intent to verified delivery.
- `jue-extract` Skill: inventory, redact, and extract existing Agent assets into `.ai/`.
- `jue-sync-local` Skill: preview, apply, and verify across Agents, projects, or user scope.
- `jue-sync-remote` Skill: privacy checks, Git synchronization, and frozen restore on a new device.
- Nine high-frequency commands: `impl`, `fix`, `review`, `refactor`, `explain`, `test`, `doc`, `optimize`, and `security`.
- Content defaults to English. Set `language: 'zh'` in the project configuration to use Chinese.

## Bilingual convention

- Keep `AGENTS.md` and `AGENTS.en.md` semantically aligned.
- Commands use `prompt.md` and `prompt.en.md`.
- Skills use `SKILL.md` and `SKILL.en.md`.

## License

[MIT](https://github.com/zenHeart/ai-jue/blob/main/LICENSE)
