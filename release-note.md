# Clean up Adapter contract test outputs

The shared testkit now removes its temporary output after each case, including failed assertions. Adapter authors can inspect generated files inside `confirmNatively` before it returns. Caller-owned native fixtures stay in place.

- ai-jue-core@v3.1.7
