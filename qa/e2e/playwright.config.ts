import { createPlaywrightDockerConfig } from "@patricktree-stack/config-playwright/playwright-docker";
import { defineConfig } from "@playwright/test";
const base = createPlaywrightDockerConfig();
const remote = base.use?.connectOptions;
export default defineConfig(base, {
  testDir: "src",
  outputDir: "playwright-output",
  use: {
    timezoneId: "UTC",
    viewport: { width: 1280, height: 720 },
    ...(remote
      ? { connectOptions: { ...remote, exposeNetwork: "<loopback>" } }
      : { channel: "chrome" }),
  },
});
