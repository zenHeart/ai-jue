---
name: jue-sync-local
description: 在项目与用户目录之间移动技能的使用范围，组合本地与 npm 预设，把技能和附件适配到 Codex、Claude Code。
---

# 只适配所选技能

1. 使用 `jue inspect --assets` 的清单。以明确请求为先，未知时根据当前 Agent 和范围推荐目标。若 `compatibility` 发现其他 Agent 且用户未限定目标，一次询问是否一起适配。用户目录单独确认。
2. 需要收录时使用 `jue-extract`。组合时检查 `ai.config.js` 的 `presets` 顺序，核对项目覆盖的正文与继承的附件。只在可信目录加载配置。
3. 对每个目标运行 `jue apply --skill review --adapter codex --dry-run`，替换实际名称与目标。个人来源加 `--config "~/.ai-jue"`，先把波浪号展开为绝对路径。提升为个人技能加 `--scope user`。冲突时保留两端并比较，禁止用整目录应用绕过冲突。
4. 确认后去掉 `--dry-run` 写入，再用 `--check` 检查。请新会话调用该技能并返回附件中的非敏感标记，核对实际加载路径，未读回时明确标记。
