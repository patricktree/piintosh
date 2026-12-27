import type { KnipConfig } from "knip";
export default {
  ignoreWorkspaces: [".patricktree-stack/**"],
  exclude: ["catalog"],
  workspaces: {
    ".": {},
    "apps/hub": {},
    "apps/web-app": { entry: ["src/main.tsx"] },
    "libs/*": {},
    "qa/e2e": {},
    "apps/pi-roam-plugin": {
      entry: ["src/server.ts"],
      ignoreDependencies: ["@earendil-works/pi-roam"],
    },
    "tooling/validation-gates": {},
  },
} satisfies KnipConfig;
