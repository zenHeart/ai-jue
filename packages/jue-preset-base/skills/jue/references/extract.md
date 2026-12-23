# 找到可验证的做法

1. 盘点 `jue inspect --assets`。用户要求从历史提炼时运行 `jue inspect --assets --sessions`。只看本机汇总。先匹配项目，项目没有匹配请求才考虑主目录。`partial` 表示覆盖有限。没有证据时请用户演示一次。
2. 按重复次数、节省的步骤和可验证性排序。一次性、未验证、依赖凭据或涉及第三方隐私的内容留在原处。比较已有技能的触发条件、动作和附件。同名先比较，近似优先补充，冲突列明差异请用户选择。
3. 收录整个项目时用 `jue init --from claude --dry-run --yes` 预览，替换实际来源。除技能外还要逐项核对指令、规则、命令、子 Agent、Hooks 和 MCP。规则、命令和子 Agent 要比对正文与元数据。核对 Claude 规则的 `paths` 与收录后的 `globs`，有冲突时保留两份。单个技能按下一步处理。

4. 已有技能用 `jue init --from claude --skill review --dry-run`，替换来源和名称。读取个人技能加 `--scope user`，保存为个人来源加 `--destination user`。核对范围和附件后，获准再去掉 `--dry-run`。
5. 重复主题只是线索。从当前对话和项目中验证实际操作，抽象输入、触发条件、步骤、停止条件和可复现检查。先展示脱敏草稿及依据。获准后按 `destination` 在 `<name>/SKILL.md` 写入唯一来源，frontmatter 包含 `name` 与说明使用时机的 `description`。只附审查过的相对路径文件。禁止复制历史、身份、私人路径或密钥。
6. 使用 `reuse.md` 在目标验证，再考虑分享。
