import { describe, expect, it } from "vitest";
import {
  hasPosixInlineEnvironmentAssignment,
  shouldWarnWindowsHook,
} from "../../src/commands/validate";

describe("validate hook diagnostics", () => {
  it("detects POSIX inline environment assignments", () => {
    expect(hasPosixInlineEnvironmentAssignment("TOKEN=value node script.js")).toBe(true);
    expect(hasPosixInlineEnvironmentAssignment("node script.js")).toBe(false);
  });

  it("accepts an explicit Windows command as the portable projection", () => {
    expect(shouldWarnWindowsHook({ script: "TOKEN=value node script.js" })).toBe(true);
    expect(
      shouldWarnWindowsHook({
        script: "TOKEN=value node script.js",
        commandWindows: "set TOKEN=value && node script.js",
      }),
    ).toBe(false);
  });
});
