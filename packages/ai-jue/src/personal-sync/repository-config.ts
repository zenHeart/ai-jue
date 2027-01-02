/** Prepare portable config from canonical selections already resolved by the trusted Host.
 * Package identity is distinct from Adapter identity, even for a shared native root.
 */
export function personalRepositoryConfig(
  selections: readonly { selection: string; packageName: string; version: string }[],
) {
  if (!selections.length) throw new Error("Select at least one --adapter.");
  const dependencies = new Map<string, string>();
  const targets = new Map<string, { artifact: "project"; scope: "user" }>();
  for (const { selection, packageName, version } of selections) {
    const suffix = selection.slice(packageName.length);
    if (!packageName || !version || (selection !== packageName &&
      (!selection.startsWith(packageName + "#") || suffix.length < 2 || suffix.slice(1).includes("#"))))
      throw new Error("Expected a canonical Adapter package selection.");
    const previous = dependencies.get(packageName);
    if (previous !== undefined && previous !== version)
      throw new Error("Conflicting resolved Extension versions: " + packageName);
    dependencies.set(packageName, version);
    targets.set(selection, { artifact: "project", scope: "user" });
  }
  return {
    dependencies: Object.fromEntries(dependencies),
    config: { extensions: [...dependencies.keys()], targets: Object.fromEntries(targets) },
  };
}
