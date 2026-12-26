const assert = require("node:assert/strict");
const { test } = require("node:test");
const { timedSpawn, createSpawnTimingSummary } = require("./matrix-timing");

test("reports elapsed time without leaking command arguments or child output", () => {
  const events = [];
  const result = timedSpawn("fixture:apply", process.execPath,
    ["-e", "console.log('synthetic-private-marker')"], { encoding: "utf8", timeout: 5000 },
    line => events.push(line));
  assert.equal(result.status, 0);
  assert.match(result.stdout, /synthetic-private-marker/);
  assert.equal(events.length, 1);
  assert.match(events[0], /^\[matrix timing\] fixture:apply elapsed=\d+ms status=0$/);
});

test("preserves nonzero exits and timeout errors", () => {
  const events = [];
  const run = (label, code, timeout) => timedSpawn(label, process.execPath,
    ["-e", code], { encoding: "utf8", timeout }, line => events.push(line));
  assert.equal(run("fixture:fail", "process.exit(7)", 5000).status, 7);
  const timedOut = run("fixture:timeout", "setInterval(() => {}, 1000)", 100);
  assert.equal(timedOut.status, null);
  assert.equal(timedOut.error?.code, "ETIMEDOUT");
  assert.match(events[0], /^\[matrix timing\] fixture:fail elapsed=\d+ms status=7$/);
  assert.match(events[1], /^\[matrix timing\] fixture:timeout elapsed=\d+ms status=ETIMEDOUT$/);
});

test("summarizes only observed child phases and preserves every outcome", () => {
  const summary = createSpawnTimingSummary();
  const lines = [];
  const run = (phase, code, timeout = 5000) => summary.run(phase, process.execPath,
    ["-e", code], { encoding: "utf8", timeout });
  assert.match(run("preview", "console.log('synthetic-private-marker')").stdout, /synthetic-private-marker/);
  assert.equal(run("preview", "process.exit(7)").status, 7);
  const timedOut = run("apply", "setInterval(() => {}, 1000)", 100);
  assert.equal(timedOut.status, null);
  assert.equal(timedOut.error?.code, "ETIMEDOUT");
  summary.report("asset-lifecycle", line => lines.push(line));
  assert.equal(lines.length, 2);
  const preview = lines[0].match(/^\[asset-lifecycle timing\] preview calls=2 total=(\d+)ms max=(\d+)ms outcomes=0:1,7:1$/);
  assert.ok(preview, lines[0]);
  assert.ok(Number(preview[1]) >= Number(preview[2]));
  assert.match(lines[1], /^\[asset-lifecycle timing\] apply calls=1 total=\d+ms max=\d+ms outcomes=ETIMEDOUT:1$/);
});
