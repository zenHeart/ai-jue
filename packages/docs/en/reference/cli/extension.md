# Check an Extension

Review the package entry and dependencies before checking metadata and fixtures. Replace `./fixtures` with your directory. For a multi-Adapter package pass its ID with `--adapter`.

```bash
jue inspect --extension ai-jue-adapter-codex --diagnostics
jue inspect --extension ai-jue-adapter-codex --fixtures ./fixtures
```

Each fixture reports `name` and `ok`. An empty suite or failed checks return 2. See the [Extension API](../extension-api.md).
