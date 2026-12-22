# Preserve custom capabilities during direct conversion

Jue now passes namespaced values from the source Adapter to the target through the same schema checks used for configured capabilities. Earlier versions could report success while dropping a field. Review affected files against a backup before applying again.

If your project sets `extensions`, list both source and target packages there. Select your trusted source by ID, alias or `package#adapterId`. An undeclared source or invalid capability stops conversion before writing.

- ai-jue@v3.1.13
- jue-preset-base@v3.1.13
