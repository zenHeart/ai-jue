import path from "path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "ai-jue-core/testkit": path.resolve(__dirname, "packages/ai-jue-core/src/adapter-contract-kit.ts"),
      "ai-jue-core": path.resolve(__dirname, "packages/ai-jue-core/src/index.ts"),
    },
  },
  test: {
    env: {
      // Prevent accidental real npm installs when a test reaches Apply's
      // default installer. Tests that verify installation inject a mock.
      AI_JUE_DISABLE_AUTO_INSTALL: "1",
    },
    include: ["packages/**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}"],
    exclude: ["**/node_modules/**", "**/dist/**"],
  },
});
