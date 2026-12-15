# 预设的安装与检查

在消费项目中检查已安装的预设版本和实际生成结果。下面使用[组合示例](../../guide/presets.md)的配置。

```bash
npm ls jue-preset-base jue-preset-team
npx jue apply --adapter codex --dry-run
npx jue apply --adapter codex --check
```

`--check` 适合检查已生成的文件。首次生成或更新时，审查预览后先运行 `npx jue apply --adapter codex`。

在预设源码目录执行 `npm pack --dry-run --ignore-scripts` 核对发布内容。参见[预设包约定](../preset-manifest.md)和[本地验证](../../guide/local-preset-development.md)。
