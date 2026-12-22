# 冻结重建

审阅检出内容、配置和依赖来源，执行 `npm ci --ignore-scripts`，再运行 `npx jue apply --adapter codex --frozen --dry-run`。确认后去掉预览参数，完成后加 `--check` 复核。

- 项目原创资产、配置、package.json 和 package-lock.json 一起提交。`file:` 输入放在同一提交中。
- npm 预设和扩展逐项声明并锁定。核对安装版本与锁中完整性字段。本地链接指向的包由同一 Git 工作树跟踪。
- 公开的 `github:` 单项来源固定完整提交 SHA。归档 `integrity` 使用核验过的 SRI 摘要。只读模式读取远程归档需要本机已有缓存。
- 更新时显式修改依赖或提交号，审查差异并从干净检出重新验证。

在 `extensions` 声明目标 npm 包。重复检查时通过本机签名记录辨认生成的技能。应用和检查之间保留项目运行目录，新的检出只带原创资产与声明。

Git 依赖锁定的提交和 npm 包的归档摘要分别核对。遇到 `Missing npm integrity` 时，使用带摘要的[团队包归档](../../guide/local-preset-development.md#private-preset)并重建锁文件。
