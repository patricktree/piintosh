import { spawn } from "node:child_process";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { test, expect } from "@playwright/test";

test("a real MCP publisher changes the Wokyis screen without a reload", async ({ page }) => {
  const hub = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: "../../apps/hub",
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const client = new Client({ name: "display-test", version: "1" });
  try {
    const [line] = await once(hub.stdout, "data", { signal: AbortSignal.timeout(8000) });
    const port = /port (\d+)/u.exec(String(line))?.[1];
    if (!port) {
      throw new Error(`Missing port in ${String(line)}`);
    }
    const base = `http://127.0.0.1:${port}`;
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base)));
    await page.clock.setFixedTime(new Date("2026-01-01T10:42:00Z"));
    await page.goto(base);
    await expect(page.locator("body")).toBeVisible();
    const result = await client.callTool({
      name: "report_activity",
      arguments: { machine: "MacBook", state: "working", activity: "Building Piintosh", active: 1 },
    });
    expect(result.isError).not.toBe(true);
    await expect(page.getByText(/MacBook/i).first()).toBeVisible();
    await expect(page.locator("p")).toContainText("Building Piintosh");
    const hands = page.locator(".tap");
    await expect(hands).toHaveCount(2);
    await expect(hands.first()).toHaveCSS("animation-name", "type-key");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(hands.first()).toHaveCSS("animation-name", "none");
    await expect(page).toHaveScreenshot("working.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.001,
    });
    const originalLine = await page.locator("p").boundingBox();
    const longName =
      "Review the changes to the deployment workflow and confirm the registry image supports both platforms";
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "MacBook", state: "working", activity: longName, active: 2 },
    });
    const activity = page.locator(".activity");
    await expect(activity).toHaveAttribute("title", longName);
    await expect(activity).toHaveCSS("text-overflow", "ellipsis");
    expect(await activity.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(
      true,
    );
    await expect(page.locator(".count")).toHaveText("· 2 active");
    await expect(page.locator(".count")).toBeInViewport({ ratio: 1 });
    expect((await page.locator("p").boundingBox())?.height).toBe(originalLine?.height);
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "MacBook", state: "error", activity: "Build docs" },
    });
    await expect(page.getByRole("heading", { name: "Session failed" })).toBeVisible();
    await expect(page.locator(".activity")).toHaveText("Build docs");
    await expect(page.getByText("Check Pi Roam")).toBeVisible();
    await expect(page).toHaveScreenshot("failure.png", {
      animations: "disabled",
      maxDiffPixelRatio: 0.001,
    });
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "MacBook", state: "error" },
    });
    await expect(page.locator(".activity")).toHaveText("Check Pi Roam");
    await expect(page.getByText("Build docs")).toHaveCount(0);
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "MacBook", state: "idle", activity: "Finished" },
    });
    await expect(page.locator("p")).toHaveText("Finished");
    await expect(hands).toHaveCount(0);
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "Mini", state: "waiting" },
    });
    await page.getByRole("button", { name: "Machines", exact: true }).click();
    await page.getByRole("button", { name: /Mini · waiting/ }).click();
    await expect(page.locator("h1")).toHaveText("Mini");
  } finally {
    hub.kill();
    await client.close();
  }
});
