# 冻结重建

审阅检出内容、配置和依赖来源，执行 `npm ci --ignore-scripts`，再运行 `npx jue apply --adapter codex --frozen --dry-run`。确认后去掉预览参数，完成后加 `--check` 复核。

- 项目原创资产、配置、package.json 和 package-lock.json 一起提交。项目配置引用的 `file:` 输入放在同一提交中。
- npm 预设和扩展逐项声明并锁定。核对安装版本与锁中完整性字段。本地链接指向的包由同一 Git 工作树跟踪。
- `github:` 单项来源固定完整提交 SHA。归档 `integrity` 使用核验过的 SRI 摘要。公开来源直接读取归档，私有来源使用运行时 GitHub 令牌或本机 `gh auth login` 状态。只读模式读取远程归档需要本机已有缓存。
- 更新时显式修改依赖或提交号，审查差异并从干净检出重新验证。

团队预设通过 `file:./capabilities/review` 引用随包交付的文件时，相对路径从该预设的目录解析。发布者用 `npm pack --dry-run --ignore-scripts` 确认正文和附件都在包内。使用者提交项目依赖和锁文件，在干净检出运行 `npm ci --ignore-scripts` 校验并恢复归档。运行冻结预览时，核对目标中是否包含 `review` 的附件。

在 `extensions` 声明目标 npm 包。重复检查时通过本机签名记录辨认生成的技能。应用和检查之间保留项目运行目录，新的检出只带原创资产与声明。

Git 依赖锁定的提交和 npm 包的归档摘要分别核对。遇到 `Missing npm integrity` 时，使用带摘要的[团队包归档](../../guide/local-preset-development.md#private-preset)并重建锁文件。
