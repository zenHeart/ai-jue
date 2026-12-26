const { spawnSync } = require("node:child_process");
const { performance } = require("node:perf_hooks");

function measureSpawn(command, args, options) {
  const start = performance.now();
  const result = spawnSync(command, args, options);
  const status = result.error?.code || result.status || (result.status === 0 ? 0 : "no-exit");
  return { result, status, elapsed: performance.now() - start };
}

// Report only a fixture phase, elapsed wall time and outcome; never child arguments or output.
function timedSpawn(label, command, args, options, report = console.log) {
  const { result, status, elapsed } = measureSpawn(command, args, options);
  report(`[matrix timing] ${label} elapsed=${Math.round(elapsed)}ms status=${status}`);
  return result;
}

// Aggregate caller-owned fixture phases without retaining arguments, output or paths.
function createSpawnTimingSummary() {
  const phases = new Map();
  return {
    run(label, command, args, options) {
      const { result, status, elapsed } = measureSpawn(command, args, options);
      const phase = phases.get(label) || { calls: 0, total: 0, max: 0, outcomes: new Map() };
      phase.calls++;
      phase.total += elapsed;
      phase.max = Math.max(phase.max, elapsed);
      phase.outcomes.set(status, (phase.outcomes.get(status) || 0) + 1);
      phases.set(label, phase);
      return result;
    },
    report(label, report = console.log) {
      for (const [name, phase] of phases) {
        const outcomes = [...phase.outcomes].map(([status, count]) => `${status}:${count}`).join(",");
        report(`[${label} timing] ${name} calls=${phase.calls} total=${Math.round(phase.total)}ms max=${Math.round(phase.max)}ms outcomes=${outcomes}`);
      }
    },
  };
}

module.exports = { timedSpawn, createSpawnTimingSummary };
