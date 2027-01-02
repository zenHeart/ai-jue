# RFC-0014 Contributing conversions to an existing Adapter

> Status is Proposed, pending review. The behavior below is a proposal.
> Related work includes [architecture issue #44](https://github.com/zenHeart/ai-jue/issues/44), [RFC-0008](./0008-extension-owned-capability-registry.md) and [RFC-0009](./0009-adapter-read-contract.md).

## Background

A team defines a new Capability in an Extension and wants to keep using its existing Adapter. Users need to know which targets received the value, whether another machine can reproduce it and whether extraction preserves it.

An independent npm fixture registers `neutral/badge`. Its sample Adapter writes the value to a JSON file. When selecting only Codex, changing the value can still produce exit 0 from `apply --check`. Extraction requires a dedicated writer. These results distinguish conversion, drift detection and portable storage. The fixture serves only as a contract test.

## Goals

Let maintainers contribute bidirectional conversions through the public Extension contract. Show users coverage and gaps for each target before the first write.

## Non-goals

Keep the six concepts and the Canonical DSL. The first phase covers additions. Replacing implementations, installing system tools and authorizing accounts are separate decisions.

## Alternatives

- Publish an independent Adapter. This works for a new target but duplicates existing conversions for the same target.
- Override methods in load order. Dependency order could change which code writes a file, making audits and recovery difficult.
- Declare conversions in an Extension and have the host match them before execution. This requires explicit compatibility and conflict handling and is the recommended option.

## Decision

We propose declaring target support and explicitly enabling third-party conversions. Test two real uses before choosing public fields and versions. Runtime behavior stays unchanged pending review.

## Detailed contract

1. Reuse the trusted package list and frozen registry. Record the type and version, owning package, conversion provider, target Adapter and compatibility range, Artifact and scope. Distinguish the Adapter package version from the target application version. A dependency needs explicit activation.
2. Preview, check and apply use the same matching result. Report matched, explicitly unsupported and undeclared cases per target. Stop by default for explicit lack of support. Allow `--skip-unsupported` with an itemized report. Missing declarations leave support unknown because an existing third-party Adapter may process the value internally.
3. Under the new contract, unknown types, unverifiable compatibility and competing claims on the same path and field fail the entire plan with a nonzero exit before writing. Combine disjoint fields in shared files only through existing merge strategies. Identify the package, type and target on failure.
4. Conversions reuse Adapter read and planning methods. The host validates scope and executes changes. Extraction first verifies a registered type and portable serialization. If either is missing, stop and preserve source files. Only a receipt from the consuming target can change native status from `unconfirmed` to confirmed.

## Security

Restrict declared conversions to authorized targets and scopes. Reuse path, credential, private field and write checks. In-process guards cannot isolate arbitrary package code. Lock provider, conversion version, target compatibility and scope. Fail frozen rebuilds on drift before writing.

## Compatibility and migration

Legacy Adapters keep their current path with separate diagnostics for missing declarations. New versions opt into strict matching. To roll back, restore the prior configuration and locked dependencies, preview changes and check the managed baseline. Restore files automatically only when current contents match the last write.

## Acceptance criteria

- Two independently installed real Extensions each pass preview, apply, second apply with zero drift, extraction and rebuild on the same unmodified Adapter. Use identical tests for official and third-party packages.
- Change a test value and detect drift on supported targets. Cover legacy targets, version mismatches, scope mismatches, duplicate registrations, path conflicts, skip reports and private fields. Keep every target unchanged on failure.
- Check frozen rebuilds, rollback refusal after a manual edit and native receipts. Record the fixture JSON round trip separately.

## Open questions

1. Should legacy Adapters warn for one release before blocking writes for undeclared types by default?
2. Which two real uses should come first? Should the owning Extension serialize portable values, or should extraction require a file source selected by the user?
