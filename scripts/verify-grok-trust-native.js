#!/usr/bin/env node
/** Negative trust control only; never grants project trust or invokes a model. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { parseArgs } = require("node:util");

async function main() {
  // A version-specific run must not accidentally use the default PATH client.
  const { values } = parseArgs({ options: {
    binary: { type: "string" },
    "expect-version": { type: "string" },
  } });
  const expectedVersion = values["expect-version"];
  if (values.binary !== undefined || expectedVersion !== undefined) {
    assert.ok(values.binary && path.isAbsolute(values.binary), "An absolute --binary is required");
    assert.ok(expectedVersion && expectedVersion.trim() === expectedVersion, "An exact --expect-version is required");
  }
  const binary = values.binary ?? "grok";
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "jue-grok-trust-")));
  try {
    const home = path.join(root, "home");
    const project = path.join(root, "project");
    const tmp = path.join(root, "tmp");
    for (const dir of [home, project, tmp]) fs.mkdirSync(dir);
    // Do not inherit account tokens, config, sockets or Git credential helpers.
    const env = {
      PATH: process.env.PATH, HOME: home, TMPDIR: tmp,
      XDG_CONFIG_HOME: path.join(home, ".config"),
      XDG_DATA_HOME: path.join(home, ".local/share"),
      XDG_CACHE_HOME: path.join(home, ".cache"),
      GROK_HOME: path.join(home, ".grok"),
      GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null",
      NO_COLOR: "1", TERM: "dumb",
    };
    const run = (command, args) => execFileSync(command, args, {
      cwd: project, env, encoding: "utf8", timeout: 15000, maxBuffer: 2_000_000,
    });
    run("git", ["init", "-q"]);
    const fixtures = [
      ["jue-control-project-grok", project, ".grok/skills"],
      ["jue-control-project-shared", project, ".agents/skills"],
      ["jue-control-user-grok", home, ".grok/skills"],
      ["jue-control-user-shared", home, ".agents/skills"],
    ].map(([name, base, relative]) => ({
      name, file: path.join(base, relative, name, "SKILL.md"), user: base === home,
    }));
    const inspect = () => {
      const result = JSON.parse(run(binary, ["inspect", "--json"]));
      assert.equal(typeof result.grokVersion, "string");
      if (expectedVersion !== undefined) {
        assert.equal(result.grokVersion, expectedVersion, "Native client version mismatch");
      }
      assert.ok(Array.isArray(result.skills));
      assert.equal(typeof result.projectTrusted, "boolean");
      return result;
    };
    const match = (result, fixture) => result.skills.filter(skill => skill.name === fixture.name);
    const before = inspect();
    // Exercise the built Adapter and common executor, not just hand-written files.
    const { applyChangesOrThrow } = require("ai-jue-core");
    const adapter = require("ai-jue-adapter-grok").default.adapters[0];
    let projected = 0;
    for (const fixture of fixtures) {
      assert.equal(match(before, fixture).length, 0);
      if (fixture.name.endsWith("-shared")) {
        const root = fixture.user ? home : project;
        const scope = fixture.user ? "user" : "project";
        const context = { artifactRoot: root, scope };
        const marker = "Synthetic attachment for " + fixture.name + "\n";
        const canonical = { skills: { [fixture.name]: {
          name: fixture.name, description: "Synthetic native verification fixture",
          content: "Read references/checklist.md.",
          prompt: "Read references/checklist.md.",
          references: { "checklist.md": marker },
        } } };
        const privateFile = path.join(root, ".grok/skills",
          fixture.user ? "jue-control-user-grok" : "jue-control-project-grok", "SKILL.md");
        const original = fs.readFileSync(privateFile);
        const changes = await adapter.write(canonical, context);
        assert.ok(changes.length > 0);
        assert.ok(changes.every(change => change.target === "grok" &&
          change.scope === scope && change.path.startsWith(".agents/skills/")));
        assert.ok(!fs.existsSync(fixture.file), "Planning must not write");
        applyChangesOrThrow(root, changes);
        assert.equal(fs.readFileSync(path.join(path.dirname(fixture.file), "references/checklist.md"), "utf8"), marker);
        assert.deepEqual(await adapter.read(context), canonical);
        assert.deepEqual(await adapter.write(canonical, context), []);
        assert.deepEqual(fs.readFileSync(privateFile), original);
        assert.equal((await adapter.confirm([], context)).status, "unconfirmed");
        projected++;
        continue;
      }
      fs.mkdirSync(path.dirname(fixture.file), { recursive: true });
      fs.writeFileSync(fixture.file, [
        "---", "name: " + fixture.name, "description: Synthetic native verification fixture",
        "---", "Return the synthetic marker.", "",
      ].join("\n"));
    }
    assert.equal(projected, 2);
    const after = inspect();
    assert.equal(after.grokVersion, before.grokVersion);
    assert.equal(after.projectTrusted, false, "Expected an untrusted synthetic project");
    for (const fixture of fixtures) {
      const found = match(after, fixture);
      assert.equal(found.length, fixture.user ? 1 : 0, fixture.name);
      if (fixture.user) {
        assert.equal(found[0].source?.type, "user", fixture.name);
        assert.equal(found[0].source?.path, fixture.file, fixture.name);
      }
    }
    console.log(JSON.stringify({
      version: after.grokVersion, baselineTrusted: before.projectTrusted,
      projectTrusted: after.projectTrusted, baselineAbsent: 4,
      projectAbsent: 2, userDiscovered: 2, projected, nativeConfirmation: "partial",
    }));
    console.log("Grok negative trust control passed; trusted project and model consumption not verified.");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

if (require.main === module) main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
