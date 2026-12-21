# 检查 Extension

先审核包入口和依赖，再检查扩展元数据和测试夹具。把 `./fixtures` 换成实际目录，多适配器包用 `--adapter` 选择 ID。

```bash
jue inspect --extension ai-jue-adapter-codex --diagnostics
jue inspect --extension ai-jue-adapter-codex --fixtures ./fixtures
```

每个直接子目录代表一份原生样本。检查会用所选 Adapter 读取样本，校验 Canonical DSL，并按当前 Extension 注册的类型校验自定义值。未注册的类型和不符合声明的值都会使对应样本失败。

URL 中的 `token` 等凭据参数应引用运行时变量，例如 `?token=${TOKEN}`。示例和测试夹具也使用占位符。

检查输出逐项列出 `name` 和 `ok`。空集合或失败项返回 2。见 [Extension API](../extension-api.md)。
