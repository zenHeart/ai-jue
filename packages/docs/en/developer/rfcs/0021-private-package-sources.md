# RFC-0021 · Who retrieves private presets and individual capabilities?

> **Proposed** · 2026-12-22 · [Package distribution](https://github.com/zenHeart/ai-jue/issues/118) · [Individual access](https://github.com/zenHeart/ai-jue/issues/119)

## Context

A team keeps handoff rules, a verification assistant and a handbook connection in a private repository. One project needs the entire preset. Another needs just the connection. Both need to verify the source, preview the result and rebuild on another machine where access may differ.

In an empty project using 3.1.18, both `presets: ["team"]` and a single `npm:jue-preset-team@1.0.0` reference worked after installing a pinned local Git commit. Both reported `Missing npm integrity` under `--frozen` when the lockfile lacked an archive digest. Both passed after installing an npm archive of the same source. A simulated anonymous `github:` 404 established only that the request failed to retrieve the archive. These tests used synthetic data and did not exercise a private account.

## Goals and non-goals

Teams declare what to reuse. Each machine controls access. Preserve [Preset names](../../reference/preset-manifest.md), [individual references](../../specs/capability-source.md) and [local state boundaries](0010-shared-assets-and-runtime.md). Keep commands, manifests and Adapter responsibilities unchanged. Keep credentials outside references.

## Alternatives and proposed decision

| Option | User action | Trade-off |
| --- | --- | --- |
| A · npm install or local checkout | Obtain an authorized copy first, then select by package name, exact version or `file:` | Existing path, preferred for whole packages. Even one item needs preparation |
| B · Explicit local retrieval | Approve a repository and commit locally, then prepare the archive before preview | Consider only for teams that must retain individual `github:` references. Requires local authorization and cache management |
| C · Automatically use the current account on a miss | Declare only the source | Reject this option because nested presets could silently extend access |

Keep A as the default and decide on B separately. This proposal enables no login or download. Direct `github:` presets would also require decisions on nested resolution and lockfile ownership. Retain npm for packages.

## Detailed contract and security for option B, pending review

1. Use existing `source`, full commit `ref`, independently verified archive `integrity`, `type` and optional `path`. Stop on missing pins. The commit identifies the source. The digest binds the delivered bytes.
2. The user or CI prepares the archive outside Jue with existing read-only access limited to the repository. Bind approval to the consuming project, repository, commit and digest. A preset or nested reference cannot select an account, grant access or initiate retrieval. Reject forwarding authentication across hosts.
3. Once a private input is selected locally, use only the approved copy. Verify the digest and extraction boundaries before selecting by name. Separate private copies from public caches. Stop on expiry, revocation, account changes, missing data or changed content. Require renewed approval. Forbid fallback to anonymous fetch, public packages or other accounts.
4. With a cold cache, `--dry-run`, `--check` and diagnostics remain read-only and explain how to prepare inputs. Frozen rebuilds check the archive and extracted files. Exclude credentials, signed download URLs and response bodies from shared configuration, lockfiles, logs and errors. Authorize separately on the destination device after sync.
5. Distinguish missing local approval, explicit denial, unavailable sources and digest mismatches. Preserve anonymous 404 status and suggest checking repository, revision and visibility. [GitHub REST troubleshooting](https://docs.github.com/en/rest/using-the-rest-api/troubleshooting-the-rest-api#404-not-found-for-an-existing-resource) (checked 2026-12-22) describes 404 responses for private resources in REST. A 404 from the archive endpoint alone cannot establish why access failed.

## Compatibility, migration and rollback

Keep anonymous requests for public sources. Existing teams keep their npm dependencies and supply controlled archives with digests for frozen rebuilds. If B is approved, compare previews one item at a time. To revert, restore reviewed configuration and lockfiles, revoke local approval and handle only the private cache owned by that approval. Review applied project files separately.

## Acceptance and open questions

- Use empty projects for the whole package and a single MCP connection. Confirm that the latter writes only `.mcp.json`. Compare a Git installation missing an archive digest with an archive that has one. Verify frozen checks and repeat applications.
- Simulate approval, denial, expiry, cross-host redirects, nested sources, two accounts sharing a repository, offline rebuilds and modified content. Assert unchanged targets on failure, sanitized logs and request counts. Real private acceptance needs a separate test account and explicit authorization.
- Should maintainers adopt B? If so, who supplies revocable local proof, and how long, if at all, can it work offline? Retain A until these decisions are made.
