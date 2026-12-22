import { expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { verify } from "../../../scripts/verify-vscode-native.js";

it("isolates each VS Code host, including ad hoc suites, from the login keychain", () => {
  const homes = new Set();
  for (const suite of [undefined, "extra.cjs"]) {
    verify(suite, (_app, args, { cwd, env }) => {
      homes.add(env.HOME);
      expect(env.HOME).toBe(path.join(cwd, "home"));
      expect(env.HOME).not.toBe(process.env.HOME);
      expect(env.JUE_HOME).toBe(path.join(env.HOME, ".ai-jue"));
      expect(env.VSCODE_IPC_HOOK_CLI).toBeUndefined();
      expect(env.JUE_TEST_SUITE).toBe(suite && path.resolve(suite));
      expect(args).toEqual(expect.arrayContaining([
        "--use-mock-keychain", "--use-inmemory-secretstorage",
        "--user-data-dir=" + path.join(cwd, "data"),
        "--extensions-dir=" + path.join(cwd, "extensions"),
      ]));
      fs.writeFileSync(path.join(cwd, "passed"), "ok");
      return { status: 0 };
    });
  }
  expect(homes.size).toBe(2);
  for (const home of homes) expect(fs.existsSync(home)).toBe(false);
});

it("rejects an editor that exits before the host finishes", () => {
  expect(() => verify(undefined, () => ({ status: 0 }))).toThrow(/did not finish/);
});
