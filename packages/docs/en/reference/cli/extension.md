# Check an Extension

Review the package entry and dependencies before checking metadata and fixtures. Replace `./fixtures` with your directory. For a multi-Adapter package pass its ID with `--adapter`.

```bash
jue inspect --extension ai-jue-adapter-codex --diagnostics
jue inspect --extension ai-jue-adapter-codex --fixtures ./fixtures
```

Each immediate subdirectory holds one native sample. The selected Adapter reads it. Jue checks the Canonical DSL and validates custom values against the types registered by this Extension. Unknown types and invalid values fail the sample.

Use runtime references for credential parameters in URLs, such as `?token=${TOKEN}`. Use placeholders in examples and fixtures too.

Each fixture reports `name` and `ok`. An empty suite or failed checks return 2. See the [Extension API](../extension-api.md).
