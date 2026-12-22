# Share capability types across Adapters in one Extension

A project can select several Adapters from one installed Extension and reuse the same registered capability types across targets. If different packages register the same type, Jue still reports a conflict before writing. Declare the trusted package once in `extensions` and select each target with `--adapter package#adapterId`.

- ai-jue@v3.1.21
- jue-preset-base@v3.1.21
