# 脚手架与 CI 中的资产复用

项目模板可以包含[经过验证的配置](../guide/presets.md)、`.agents/`、`package.json` 和锁文件。检查从空目录安装后，预设、附件与适配器都能解析。共享模板里的本地目录依赖需要随模板交付或换成可安装的包。

## 项目初始化

```bash
npm ci
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex
npx jue apply --adapter codex --check
```

## 持续集成

如果生成文件随项目提交，在受信任的检出目录执行 `npm ci` 后直接运行 `npx jue apply --adapter codex --check`，让过期的文件触发失败。若在安装时生成，先执行生成，再用相同参数检查第二次运行是否仍有差异。

`jue-preset-internal` 承载本仓库的自举和治理规则。通用模板使用 `jue-preset-base` 或团队自己的预设。
