# User scope isolation for native adapters

A plugin manifest at the home root can coexist with user skills. Direct Adapter calls use native user paths even when artifactKind is omitted. Use project scope and a dedicated plugin directory for plugin reads, writes and validation.

- ai-jue-core@v3.1.6
- ai-jue-adapter-antigravity@v3.1.2
- ai-jue-adapter-claude@v3.1.4
- ai-jue-adapter-codex@v3.1.4
- ai-jue-adapter-hermes@v3.1.1
- ai-jue-adapter-openclaw@v3.0.1
