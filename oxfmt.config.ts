import { createBaseConfig } from "@patricktree-stack/config-oxfmt/oxfmt-base.js";
const base = createBaseConfig({ patricktreeStackGitSubmoduleRelativePath: ".patricktree-stack" });
export default {
  ...base,
  ignorePatterns: [...base.ignorePatterns, ".patricktree-stack/**", "pnpm-lock.yaml", "**/dist/**"],
};
