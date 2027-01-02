// The published walkthrough and upgrade baseline intentionally remain stable.
const publishedNames = [
  "ai-jue-core", "ai-jue", "ai-jue-adapter-claude", "ai-jue-adapter-codex",
  "ai-jue-adapter-workbuddy", "ai-jue-adapter-hermes", "ai-jue-adapter-openclaw",
  "ai-jue-adapter-antigravity", "jue-preset-base",
];
function consumerPackageNames(candidate, composition) {
  return candidate ? [...new Set([...publishedNames, ...composition.adapterPackages])] : [...publishedNames];
}
module.exports = { consumerPackageNames };
