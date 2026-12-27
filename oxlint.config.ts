import { config } from "@patricktree-stack/config-oxlint/oxlint-base.js";
import { defineConfig } from "oxlint";
export default defineConfig({
  ...config,
  ignorePatterns: ["**/dist/**", "**/test-results/**", "**/playwright-report/**"],
  rules: {
    ...config.rules,
    "react/react-in-jsx-scope": "off",
    "no-restricted-globals": "off",
    complexity: ["error", 40],
  },
});
