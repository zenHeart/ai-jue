const { setTimeout: sleep } = require("node:timers/promises");

// Pages starts before verification and upload. Reserve an extra polling window there.
function registryAttempts(args = []) {
  return args.includes("--include-publish") ? 81 : 41;
}

// Both upload planning and install checks must distinguish absence from a lookup failure.
async function registryVersion(item, request) {
  const response = await request("https://registry.npmjs.org/" + encodeURIComponent(item.name), {
    headers: { accept: "application/vnd.npm.install-v1+json" },
    signal: AbortSignal.timeout(15000),
    redirect: "error",
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(item.name + ": registry HTTP " + response.status);
  const { name, versions } = await response.json();
  if (name !== item.name || !versions || typeof versions !== "object" || Array.isArray(versions))
    throw new Error(item.name + ": invalid registry metadata");
  if (!Object.hasOwn(versions, item.version)) return null;
  const version = versions[item.version];
  if (version?.name !== item.name || version?.version !== item.version)
    throw new Error(item.name + ": invalid registry version");
  return version;
}

// The publish response can precede the version in npm's install metadata.
// Wait only for absent versions. Dependency and installation errors still fail the job.
async function waitForRegistry(items, request = fetch, attempts = registryAttempts(), delay = 15000) {
  if (!Array.isArray(items) || !items.length) throw new Error("Release plan is empty");
  let pending = items;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    const missing = await Promise.all(pending.map(async (item) => {
      const version = await registryVersion(item, request);
      if (!version) return item;
      // Metadata and the archive have independent cache lifetimes.
      const { tarball } = version.dist;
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
  waitForRegistry(JSON.parse(process.env.RELEASE_ITEMS), fetch, registryAttempts(process.argv.slice(2))).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { waitForRegistry, registryVersion, registryAttempts };
