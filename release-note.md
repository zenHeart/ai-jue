# Restore capabilities shipped inside locked npm presets

A team can distribute a preset that references its own files with a relative file source. After npm ci verifies the locked package, frozen preview, apply and check use the files from that package. Project files and local links still require a matching Git commit.

- ai-jue@v3.1.22
- jue-preset-base@v3.1.22
