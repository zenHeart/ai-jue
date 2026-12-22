---
description: Enforce a minimal concept budget and positive documentation
globs:
  - "README*.md"
  - "packages/docs/**/*.md"
  - "packages/docs/.vitepress/**/*.ts"
  - "packages/*/test/**/*"
  - "packages/*/fixtures/**/*"
  - "scripts/smoke-*.js"
alwaysApply: true
---

# Documentation Concept Budget

When creating or reviewing public documentation and its test fixtures:

1. Describe only the current model and executable user path.
2. Do not teach removed, rejected, or nonexistent concepts through negative
   wording such as “does not exist”, “no longer used”, or “not split into”.
3. Keep rejected alternatives only in the decision history of an RFC.
4. Do not link rejected alternatives from navigation, Guides, Reference, or
   runnable examples.
5. Treat every named noun as a concept-budget cost. Prefer an existing concept,
   a field, a method, or a plain behavior description.
6. Preserve the human-authored meaning of Jue, motivation and mission in
   both root READMEs. Review changes to intent with the maintainer.
   When syncing the Guide installation prompt, replace only that block.
7. Start each scenario with a reuse problem. Name the asset, what Jue
   does with it, where the original lives and how to verify the result.
   If removing Jue leaves the task unchanged, revise the example.
8. Test the documented workflow and observable output. Let wording and
   layout evolve. Keep sample asset contents separate from product claims.
   Use distinct markers in conversion fixtures so a test
   can identify the source, target or attachment. For intent detection,
   describe the asset operation and assert the classification.
9. Scan both locales for stale terms and commands before declaring the
   documentation complete.
