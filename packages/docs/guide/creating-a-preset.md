# 把项目技能做成团队预设

两个项目开始维护相同的技能时，把共同内容放到一个普通 npm 包里。项目差异写入 `jue.config.js`。独立命名的原创技能保留在各自的 `.agents/`。

## 1. 从一个目录开始

从 `.agents/skills/review/` 复制经过审查的正文和依赖文件到项目旁的 `team/`。检查正文中的相对路径，移除个人路径、凭据和项目专用数据。

```text
team/
├── package.json
└── skills/review/
    ├── SKILL.md
    └── references/team.md
```

## 2. 声明包内容

```json
{
  "name": "jue-preset-team",
  "version": "1.0.0",
  "private": true,
  "files": ["skills"]
}
```

`private: true` 适合本地共享。继续添加规则、命令或依赖预设时，按[预设包约定](../reference/preset-manifest.md)扩展目录与 `package.json` 中的 `ai` 字段，同步更新 `files`。

## 3. 用消费项目验证

在 `team/` 里运行 `npm pack --dry-run --ignore-scripts`，确认正文和附件都在包中。再从[本地消费项目](./local-preset-development.md)生成并验证。

**首选**用 `jue apply` 为每个目标生成技能目录。给另一个项目安装同一个包，检查[项目覆盖](./presets.md#compose)是否只影响该项目。
