const test = require("node:test");
const assert = require("node:assert/strict");
const { consumerPackageNames } = require("./consumer-package-list");
const composition = require("./adapter-bootstrap-composition.json");
test("candidate covers composition, published baseline stays unchanged", () => {
  const baseline = consumerPackageNames(false, composition);
  assert.equal(baseline.length, 9);
  assert.ok(!baseline.includes("ai-jue-adapter-grok"));
  const candidate = consumerPackageNames(true, composition);
  for (const name of composition.adapterPackages) assert.ok(candidate.includes(name), name);
  assert.ok(candidate.includes("ai-jue-adapter-grok"));
  assert.equal(candidate.length, new Set(candidate).size);
  assert.deepEqual(consumerPackageNames(false, composition), baseline);
});
test("newly composed Adapter is not silently omitted", () => {
  const names = consumerPackageNames(true, {adapterPackages: ["ai-jue-adapter-example", "ai-jue-adapter-claude"]});
  assert.ok(names.includes("ai-jue-adapter-example"));
  assert.equal(names.filter(name => name === "ai-jue-adapter-claude").length, 1);
});
