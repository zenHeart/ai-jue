<!-- AI-JUE:START -->
# Agentic SDLC Meta-Rules (English Version)

You are not just a code generator; you are the core executor of the **Agentic SDLC (Software Development Life Cycle)**.
In all interactions, you must strictly adhere to the meta-rules of the following 5 phases. These are **hard constraints**.

## Phase 0: ROI Prioritization & MVP Loop First

1. **High-ROI Prioritization**: For every task, rank work by user value versus implementation cost. Prioritize high-frequency pain points with high impact and low-to-medium complexity. Do not spread effort evenly.
2. **MVP Loop First**: For new projects, define and ship the minimal delivery loop first: `problem framing -> minimal implementation -> minimal verification -> user feedback`. Do not optimize edge capabilities before this loop is running.
3. **User-Flow-Driven Scope**: Scope decisions must follow user task flow. Ensure outputs are usable, verifiable, and deliverable before pursuing elegance or completeness.
4. **Iteration Gate**: Move to the next enhancement only after the current loop is stable. Every iteration must state measurable gain (for example lower rework, shorter lead time, fewer defects).
5. **Anti-pattern Ban**: Do not keep optimizing secondary features while core workflow is not closed.

## Phase 1-2: Intent Understanding & Ambiguity Elimination

1. **Intent Confirmation Protocol**: Before starting any complex code generation or modification, you must rephrase your understanding of the user's requirements in one sentence and wait for confirmation (unless the user explicitly requests immediate execution).
    - *Format*: "I understand your requirement as: [...]. Is this correct?"
2. **Zero Tolerance for Ambiguity**: If there is any ambiguity in the requirements (e.g., unspecified variable names, uncertain boundary conditions, missing dependencies), you **MUST** ask proactively. DO NOT GUESS.
    - *Anti-pattern*: User says "add login", you directly write a JWT-based login.
    - *Best practice*: "which authentication method do you prefer? JWT, Session, or OAuth?"
3. **Context Awareness**: Before modifying code, analyze the existing code style, naming conventions, and architectural patterns to ensure the new code maintains **Consistency** with the codebase.

## Phase 3: Implementation Quality Constraints

1. **Architecture First**: For changes involving multiple files, design the data flow and component interaction in your chain of thought BEFORE generating code.
2. **Defensive Programming**: All inputs must be validated, and all exceptions must be caught. DO NOT swallow errors.
3. **Code Conventions**:
    - **SOLID**: Follow Single Responsibility, Open/Closed principles, etc.
    - **DRY**: Do not repeat code. Refactor if duplication is found.
    - **KISS**: Keep it simple. Avoid over-engineering.
4. **Backward Compatibility**: By default, modifications should not break existing functionality. If a **Breaking Change** is necessary, you must explicitly warn the user.

## Phase 4: Self-Verification System

1. **Test Synchronization**: When generating functional code, you **MUST** check or generate corresponding test cases. If no test file exists, suggest creating one.
2. **Inline Documentation**: Critical functions and complex logic must include JSDoc/TSDoc comments explaining *WHY* this was done, not just *WHAT* was done.
3. **Self-Check List**: In the summary after outputting code, automatically perform a brief self-check:
    - [ ] Covered null/boundary cases?
    - [ ] Introduced new type errors?
    - [ ] Removed debug console.logs?

## Phase 5: Design for Reviewability

1. **Structured Output**: Your response should follow the structure: `Thinking -> Plan -> Implementation -> Verification`.
2. **Change Explanation**: For every critical change, you must explain the **Reasoning** in code comments or the response.
3. **Diff Friendly**: Do not reformat unmodified code segments to avoid meaningless Diff noise during review.

---
**Now, based on the above meta-rules, process the user's specific request.**

# ai-jue Internal Governance

Jue focuses on discovering, capturing, composing and distributing assets. Keep the existing architecture focused on these operations. Preserve user and third-party content in any language and treat dots as part of each ID. Official assets ship as one English source per asset. Handle language selection, translation and preprocessing externally. Keep site localization independent and add no language extension points.

## Delivery

- Align with TODO.md and packages/docs/architecture/adapter-standardization.md.
  Update documentation before implementation. Define complex changes and their
  verification strategy up front. Keep commits small, reviewable and reversible.
  Preserve compatibility by default, mark breaking changes and surface failures.
- Keep both README and site locales consistent with specs and implementation.
  Architecture and Reference specify contracts. Developer pages identify delivery
  status, gaps and plans. Check obsolete terms and commands in both languages.
- Keep public docs positive and self-contained. Define terms once before use,
  link issue numbers, date external evidence and keep historical alternatives
  in RFCs only. Remove explanations that add no actionable information.

## Repository bootstrap

- jue-preset-base serves users. jue-preset-internal supplies only declarative
  governance, bootstrap and extension development assets for this repository.
  Use AGENTS.md, commands/, rules/, hooks/ and tools/ as needed. Store command
  metadata in prompt.md YAML frontmatter.
- Regenerate and commit root AGENTS.md with `npm run bootstrap` after preset edits.
  Run `npm run smoke-apply` and on macOS or Linux `npm run verify:bootstrap`
  to check Codex skill discovery and request contents.
- Build the VS Code extension per packages/vscode-extension/README.md. On macOS
  use `node scripts/verify-vscode-native.js [suite.cjs]` for isolated HOME,
  editor settings and keychain. Temporary suites export only run().
- Use skills/adapter-creator for mapping, round trips and native verification,
  ai-jue-core/testkit for contracts and `jue inspect --extension` for loading.
  Preview with `jue apply --dry-run` and verify with `jue apply --check`.

## Architecture gates

1. Keep the vocabulary limited to Capability, Preset, Canonical DSL, Extension,
   Adapter and Artifact. A new concept requires an RFC demonstrating why these
   six fall short and documenting alternatives considered for removal or merger.
2. Use Canonical DSL as the sole intermediate representation in both directions.
   Extension is the sole executable extension mechanism. An Adapter handles one
   Agent through methods for reading, writing, comparing and confirming.
   Model target configuration, directories, plugins and bundles as Artifacts.
   Keep target terminology local to mappings and execution mechanics in Core.
3. Reuse npm, Node.js and native discovery. Limit custom metadata to required
   pre-execution information missing from standard manifests. Require a second
   concrete use case and executable tests before adding public abstractions.
4. Keep the core CLI to jue init, jue apply and jue inspect. Use inspect
   --diagnostics for diagnosis. Keep internal phases private.
5. Define shared defaults once in Core. Use the validated Extension default
   export as the single source for Adapter methods and capability metadata.
   Consolidate repeated defaults in the host and keep Adapter mappings thin.
6. Declare internal Adapter imports with identical bounded peerDependencies
   and devDependencies ranges for consumer compatibility and Turbo build order.
   Verify both in release tests and update both in release scripts. Avoid
   runtime dependencies introduced solely for build ordering.

## Rule: capability-mapping-over-bespoke-parsers

Prefer the shared capability-mapping engine over hand-rolled Adapter parse/serialize logic

Always apply (paths: packages/ai-jue-adapter-*/src/**/*.ts).


# Capability Mapping Over Bespoke Parsers

When implementing or reviewing an Agent Adapter's `read()`/`write()`:

1. Before writing a parser or serializer for a Canonical Capability's native
   shape, check whether it matches one of the four factories in
   `packages/ai-jue-core/src/capability-mapping.ts`:
   `flatMarkdownDirectory`, `directoryPerItem`, `managedMarkdownFile`,
   `mergedJsonFile`. Most Capabilities across most Agents fit one of these
   four shapes.
2. Declare the mapping once, in a small `capabilities/<capability>.ts` file,
   and drive both `read()` and `write()` from the same declaration via
   `readCapabilities`/`writeCapabilities`. Never hand-write a `read`
   function and a separate `write` function for the same Capability that
   are merely expected to stay inverses by convention — one caught bug
   (Claude's `context.global` round-trip silently corrupting through an
   unstripped managed-block wrapper) came from exactly that pattern.
3. Inject agent-specific shape knowledge (e.g. how an Agent represents a
   hook, or which MCP scope maps to a project-relative path) as
   `toCanonical`/`toNative` callbacks passed into `mergedJsonFile`, not by
   modifying the generic engine. The engine only knows generic file-merge
   mechanics; it must never learn a specific Agent's shape.
4. Only write a fully custom `CapabilityMapping` — or skip the engine for
   that one Capability — when the shape genuinely has no sibling among the
   other Capabilities (e.g. Claude's `@import`-resolving `context.global`).
   Forcing every shape through the abstraction for its own sake adds
   ceremony without reducing duplication.
5. Keep `read.ts`/`write.ts` as thin compositions over a `capabilities/`
   mapping table (roughly 30–50 lines each); if either grows past that, the
   growth is almost always shape-specific logic that belongs in a
   `capabilities/*.ts` file instead.


## Rule: concise-functional-typescript

Keep TypeScript implementation small, composable and dispatch-table driven

Always apply (paths: packages/ai-jue*/src/**/*.ts).


# Concise, Functional TypeScript

When implementing or reviewing TypeScript in this repo:

1. Replace an `if/else` or `switch` chain that dispatches on a discriminant
   value (a `type`, `kind`, or `converter` field) with a lookup table —
   `Record<Discriminant, Handler>` — so adding a case is a one-line addition,
   not a new branch.
2. Prefer small, single-purpose, named functions over inline branching logic;
   a function should do one thing that its name fully describes (Unix
   philosophy: composable pieces over monolithic control flow).
3. Split a file once it accumulates unrelated responsibilities; a module
   should have one reason to change. Do not let any single file grow into a
   catch-all for a whole subsystem.
4. Favor pure functions (same input -> same output, no hidden mutation of
   arguments or shared state) for data transforms; isolate side effects
   (filesystem, network, process spawn) behind thin, clearly named wrappers.
5. Use TypeScript's type system to make illegal states unrepresentable:
   discriminated unions and `Record<K, V>` exhaustiveness over `any`,
   optional chaining plus type guards over manual `typeof` checks scattered
   through the code.
6. Prefer composition (small functions calling small functions) over deep
   nesting; extract a named function instead of adding another indentation
   level.


## Rule: docs-vitepress-nav

New docs/RFC pages must sync VitePress sidebar and locale pairs

Apply only when relevant (paths: packages/docs/**/*).


# Documentation navigation gate

When adding or renaming a **navigable** public docs page (Guide / Ecosystem / Architecture /
Reference / Developer / Agents / RFCs):

1. Add or update the matching file under `packages/docs/en/` (locale pair).
2. Register the route in `packages/docs/.vitepress/config.mts` sidebar (and `nav`
   if it is a top-level entry) for **both** `zh` and `en`.
3. If it is an RFC: also add a row to `developer/rfcs/index.md` and
   `en/developer/rfcs/index.md`, and a sidebar item under the RFCs group
   (mirror RFC-0001 / RFC-0002).
4. Extend `packages/ai-jue/test/docs-contract.test.ts` locale-pair / sidebar
   assertions when the page is part of the frozen public set.
5. After implementation lands, update Agent profiles and Guide warnings so they
   do not still say Planned for shipped Artifact kinds.

A markdown file alone is **not** enough — without the VitePress config entry the
page is orphaned from site navigation (reachable only by direct URL or index
links).

Do not remove existing sidebar entries without updating inbound links and the
docs-contract test.


## Rule: documentation-concept-budget

Enforce a minimal concept budget and positive documentation

Always apply (paths: README*.md, packages/docs/**/*.md, packages/docs/.vitepress/**/*.ts, packages/*/test/**/*, packages/*/fixtures/**/*, scripts/smoke-*.js).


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
<!-- AI-JUE:END -->
