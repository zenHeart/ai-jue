"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { parseReleaseItems, scanText } = require("./package-privacy-scan");

test("parses only explicit release package entries", () => {
  assert.deepEqual(
    parseReleaseItems("# Release\n\n- adapter-a@v1.2.3\n- adapter-b@v2.0.0\n"),
    [
      { name: "adapter-a", version: "1.2.3" },
      { name: "adapter-b", version: "2.0.0" },
    ],
  );
});

test("blocks credentials and private machine identity", () => {
  const findings = scanText(
    [
      "token=ghp_123456789012345678901234567890 # not-a-real",
      "PASSWORD='not-a-real-password'",
      "owner@example.invalid",
      "/Users/private-user/project # not-a-real",
      "http://192.168.1.10/service # not-a-real",
    ].join("\n"),
  );
  assert.deepEqual(
    findings.map((finding) => finding.rule),
    [
      "GitHub token",
      "Literal credential assignment",
      "Email address",
      "macOS home path",
      "Private/internal IPv4 address",
    ],
  );
});

test("allows public project metadata without an email", () => {
  assert.deepEqual(
    scanText('{"name":"ZenHeart","url":"https://github.com/zenHeart"}'),
    [],
  );
});

test("allows GitHub compare URLs with package version selectors", () => {
  assert.deepEqual(
    scanText(
      "## [1.2.0](https://github.com/zenHeart/ai-jue/compare/jue-preset-base@v1.1.0...jue-preset-base@v1.2.0)",
    ),
    [],
  );
});

test("allows credential environment references without allowing literals", () => {
  assert.deepEqual(scanText('"TOKEN": "${DEMO_TOKEN}"'), []);
  const literal = ["literal", "sensitive", "value"].join("-");
  assert.deepEqual(
    scanText(`"TOKEN": "${literal}"`).map((finding) => finding.rule),
    ["Literal credential assignment"],
  );
});

test("candidate scan covers new composed adapters without altering release history", () => {
  const fs = require("node:fs");
  const os = require("node:os");
  const path = require("node:path");
  const { spawnSync } = require("node:child_process");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "jue-privacy-fixture-"));
  try {
    const write = (file, content) => {
      const target = path.join(root, file);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content);
    };
    write("scripts/package-privacy-scan.js", fs.readFileSync(require.resolve("./package-privacy-scan")));
    write("scripts/adapter-bootstrap-composition.json", JSON.stringify({adapterPackages: ["adapter-old", "adapter-new"]}));
    const release = "- adapter-old@v1.0.0\n";
    write("release-note.md", release);
    for (const name of ["adapter-old", "adapter-new"]) {
      write(`packages/${name}/package.json`, JSON.stringify({name, version: "1.0.0", files: ["index.js"]}));
      write(`packages/${name}/index.js`, name === "adapter-new" ? "// owner@example.invalid\n" : "// neutral\n");
    }
    const env = {...process.env, HOME: root, USERPROFILE: root, npm_config_userconfig: path.join(root, "user.npmrc"),
      npm_config_globalconfig: path.join(root, "global.npmrc"), npm_config_cache: path.join(root, "cache"), npm_config_offline: "true"};
    const run = (...args) => spawnSync(process.execPath, [path.join(root, "scripts/package-privacy-scan.js"), ...args], {cwd: root, env, encoding: "utf8", timeout: 20000});
    assert.equal(run().status, 0, "historical release excludes the new package");
    const red = run("--candidate");
    assert.equal(red.status, 1, red.stdout + red.stderr);
    assert.match(red.stderr, /adapter-new\/index.js:1 \[Email address\]/);
    write("packages/adapter-new/index.js", "// neutral\n");
    const green = run("--candidate");
    assert.equal(green.status, 0, green.stderr);
    assert.match(green.stdout, /Candidate package privacy scan passed \(2 packages\)/);
    assert.equal(fs.readFileSync(path.join(root, "release-note.md"), "utf8"), release);
    write("scripts/adapter-bootstrap-composition.json", JSON.stringify({adapterPackages: ["adapter-missing"]}));
    const missing = run("--candidate");
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /candidate package not found: adapter-missing/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
