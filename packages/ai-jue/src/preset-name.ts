/** Normalize a Preset reference to its npm package name. */
export function normalizePresetPackageName(presetName: string): string {
  return presetName.startsWith('jue-preset-')
    ? presetName
    : `jue-preset-${presetName}`;
}
