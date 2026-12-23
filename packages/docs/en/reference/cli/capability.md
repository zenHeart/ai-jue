# Frozen restore

Review the checkout, configuration and dependency sources. Run `npm ci --ignore-scripts`, then `npx jue apply --adapter codex --frozen --dry-run`. Apply after approval and run again with `--check`.

- Commit project originals, configuration, package.json and package-lock.json together. Commit the `file:` inputs referenced by your project configuration with it.
- Declare and lock each npm preset and Extension. Check the installed version and lock integrity. Track local links in Git.
- Pin `github:` Capability sources to a full commit SHA. Set archive `integrity` to the verified SRI digest. Public sources read the archive directly, while private sources use a runtime GitHub token or the host's `gh auth login` state. Read-only resolution of remote archives needs a populated cache.
- Change the dependency or revision explicitly, review the diff and rerun from a fresh checkout.

When a team preset references `file:./capabilities/review`, resolve the path relative to that preset. As the author, run `npm pack --dry-run --ignore-scripts` to check that the package includes the content and attachments. As a consumer, commit the project dependencies and lockfile, then run `npm ci --ignore-scripts` in a clean checkout to verify and restore the archive. Look for the `review` attachments in the frozen preview.

Declare the target npm package in `extensions`. Repeated checks distinguish local generated skills by their signed receipts. Preserve the project runtime between apply and check. A new checkout should contain originals and declarations only.

Check the Git revision and npm archive digest separately. For `Missing npm integrity`, switch to a [team package archive](../../guide/local-preset-development.md#private-preset) with a digest and regenerate the lockfile.
