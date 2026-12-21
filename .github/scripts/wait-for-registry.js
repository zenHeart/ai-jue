const { setTimeout: sleep } = require("node:timers/promises");

// The publish response can precede the version in npm's install metadata.
// Wait only for absent versions. Dependency and installation errors still fail the job.
async function waitForRegistry(items, request = fetch, attempts = 41, delay = 15000) {
  if (!Array.isArray(items) || !items.length) throw new Error("Release plan is empty");
  let pending = items;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const missing = await Promise.all(pending.map(async (item) => {
      const response = await request("https://registry.npmjs.org/" + encodeURIComponent(item.name), {
        headers: { accept: "application/vnd.npm.install-v1+json" },
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 404) return item;
      if (!response.ok) throw new Error(item.name + ": registry HTTP " + response.status);
      const { versions } = await response.json();
      if (!Object.hasOwn(versions, item.version)) return item;
      // Metadata and the archive have independent cache lifetimes.
      const { tarball } = versions[item.version].dist;
      if (new URL(tarball).origin !== "https://registry.npmjs.org") throw new Error("Unexpected tarball origin");
      const archive = await request(tarball, {
        method: "HEAD", redirect: "error", signal: AbortSignal.timeout(15000),
      });
      if (archive.status === 404) return item;
      if (!archive.ok) throw new Error(item.name + ": tarball HTTP " + archive.status);
      return null;
    }));
    pending = missing.filter(Boolean);
    if (!pending.length) return;
    const names = pending.map(({ name, version }) => name + "@" + version).join(", ");
    if (attempt === attempts) throw new Error("Unavailable on npm: " + names);
    console.log("Waiting for " + names);
    await sleep(delay);
  }
}

if (require.main === module) {
  waitForRegistry(JSON.parse(process.env.RELEASE_ITEMS)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { waitForRegistry };
