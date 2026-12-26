const { spawnSync } = require("node:child_process");
const { performance } = require("node:perf_hooks");

// Report only a fixture phase, elapsed wall time and outcome; never child arguments or output.
function timedSpawn(label, command, args, options, report = console.log) {
  const start = performance.now();
  const result = spawnSync(command, args, options);
  const status = result.error?.code || result.status || (result.status === 0 ? 0 : "no-exit");
  report(`[matrix timing] ${label} elapsed=${Math.round(performance.now() - start)}ms status=${status}`);
  return result;
}

module.exports = { timedSpawn };
