# 检查 Extension

先审核包入口和依赖，再检查扩展元数据和测试夹具。把 `./fixtures` 换成实际目录，多适配器包用 `--adapter` 选择 ID。

```bash
jue inspect --extension ai-jue-adapter-codex --diagnostics
jue inspect --extension ai-jue-adapter-codex --fixtures ./fixtures
```

检查输出逐项列出 `name` 和 `ok`。空集合或失败项返回 2。见 [Extension API](../extension-api.md)。
