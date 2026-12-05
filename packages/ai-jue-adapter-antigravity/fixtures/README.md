# Antigravity fixtures

The project fixture exercises `.agents/` and managed `AGENTS.md` round-trips.
The plugin fixture is validated with the local Antigravity CLI:

```bash
agy plugin validate --strict --json packages/ai-jue-adapter-antigravity/fixtures/plugin
```

The command must finish with exit code `0`. Project customizations require a
runtime smoke test because Antigravity documents no equivalent project
validator.
