# Keep team instructions when a nested preset is misconfigured

Earlier versions could skip a dependency or coerce its name and report an incomplete projection as up to date. Jue now stops before applying a malformed preset and reports the package and field.

In the source package.json use an object for ai and an array of nonempty names for ai.presets, even for a single dependency. Update the dependency in the consuming project, preview the affected targets and compare against the original instructions and attachments before applying. Presets with no dependencies can omit the list or use an empty array.

- ai-jue@v3.1.16
- jue-preset-base@v3.1.16
