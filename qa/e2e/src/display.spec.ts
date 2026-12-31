import { spawn } from "node:child_process";
import { once } from "node:events";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { test, expect } from "@playwright/test";

const isCut = (el: HTMLElement) => el.scrollWidth > el.clientWidth;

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
    await page.goto(`${base}/?classic`);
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

test("Desk groups live helpers under their parent and directs the display without input", async ({
  page,
}) => {
  const hub = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: "../../apps/hub",
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const client = new Client({ name: "team-test", version: "1" });
  try {
    const [line] = await once(hub.stdout, "data", { signal: AbortSignal.timeout(8000) });
    const port = /port (\d+)/u.exec(String(line))?.[1];
    if (!port) {
      throw new Error("Missing port");
    }
    const base = `http://127.0.0.1:${port}`;
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base)));
    const now = Date.parse("2026-01-01T10:42:00Z");
    await page.clock.install({ time: now });
    await page.emulateMedia({ reducedMotion: "reduce" });
    const send = async (sessions: Record<string, unknown>[], machine = "MacBook") => {
      const report = {
        machine,
        state: sessions.length ? "working" : "idle",
        active: sessions.length,
        sessions,
      };
      const response = await client.callTool({ name: "report_activity", arguments: report });
      expect(response.isError).not.toBe(true);
    };
    const snapshot = async (label: string) => {
      await page.evaluate(async () => {
        await document.fonts.ready;
      });
      await expect(page).toHaveScreenshot(`${label}.png`, {
        animations: "disabled",
        maxDiffPixelRatio: 0.001,
      });
    };
    const parent = {
      name: "Cover images",
      phase: "editing",
      startedAt: now - 720000,
      key: "s1",
      subagents: 0,
    };
    const team = {
      ...parent,
      subagents: 3,
      phase: "delegating",
      helpers: ["Schema", "UI", "Tests"].map((name, i) => ({
        name,
        key: String(i),
        phase: ["thinking", "editing", "testing"][i],
      })),
    };
    await send([]);
    await page.goto(base);
    await expect(page.locator(".brand")).toHaveText("Piintosh");
    await expect(page.locator(".title-bar h1")).toHaveText("Thursday, Jan 1");
    await expect(page.locator(".menu")).toHaveText(["MacBook"]);
    await expect(page.locator(".icons figcaption")).toHaveText(["MacBook"]);
    await snapshot("sleeping");
    await expect(page.locator(".rest time")).toBeVisible();
    await expect(page.locator("button")).toHaveCount(0);
    await send([parent]);
    await expect(page.locator(".solo h1")).toHaveText("Cover images");
    await expect(page.locator(".brand")).toHaveText("Piintosh");
    await expect(page.locator(".solo .caption")).toHaveText("MacBook");
    await snapshot("focus");
    const qualified = { ...parent, project: "Piintosh", name: "Avatar Improvements" };
    await send([qualified]);
    await expect(page.locator(".solo h1")).toHaveText("Avatar Improvements (Piintosh)");
    await snapshot("project");
    // Only the session is shortened. An extreme project still leaves room for it.
    const [session, project] = [
      page.locator(".qualified span").first(),
      page.locator(".qualified span").last(),
    ];
    await send([{ ...qualified, name: "Avatar Improvements ".repeat(4).trim() }]);
    await expect(session).toHaveText(/Avatar.*Improvements$/);
    expect(await session.evaluate(isCut)).toBe(true);
    expect(await project.evaluate(isCut)).toBe(false);
    await send([{ ...qualified, project: "P".repeat(100) }]);
    await expect(project).toHaveText(` (${"P".repeat(100)})`);
    expect(await session.evaluate((el) => el.clientWidth)).toBeGreaterThan(300);
    await send([{ ...team, project: "Studio" }]);
    await expect(page.locator("h1")).toHaveText("Cover images (Studio)");
    await send([team]);
    await expect(page.locator("h1")).toHaveText("Cover images");
    await expect(page.locator(".helper strong")).toHaveText(["Schema", "UI", "Tests"]);
    await expect(page.locator('.family [data-device="macbook"]')).toHaveCount(4);
    await expect(page.locator(".family .caption")).toHaveText("MacBook");
    await expect(page.locator(".helper .thought")).toHaveCount(3);
    await expect(page.locator(".helper .thought").first()).toHaveCSS("animation-name", "none");
    await expect(page.locator(".helper .retyped")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".helper .tick")).toHaveCount(3);
    await snapshot("team");
    await send([{ ...parent, subagents: 1, name: "A".repeat(100) }]);
    await expect(page.locator(".helper")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveCSS("text-overflow", "ellipsis");
    await send([{ ...parent, subagents: 8 }]);
    await expect(page.locator(".tier")).toHaveCount(2);
    await expect(page.locator(".helper")).toHaveCount(8);
    await expect(page.locator(".helper").last()).toBeInViewport({ ratio: 1 });
    await send([{ ...parent, subagents: 9 }]);
    await expect(page.locator(".many")).toContainText("+9");
    await send([team]);
    await expect(page.locator(".helper")).toHaveCount(3);
    await send([{ ...parent, returned: [{ key: "0", name: "Schema", outcome: "idle" }] }]);
    await expect(page.getByRole("status")).toContainText("Schema returned");
    await expect(page.locator(".notice .flap")).toHaveCount(1);
    await page.clock.fastForward(3100);
    await expect(page.getByRole("status")).toHaveCount(0);
    await send([{ ...parent, returned: [{ key: "1", name: "UI", outcome: "failed" }] }]);
    await expect(page.getByRole("status")).toContainText("UI failed");
    await page.clock.fastForward(3100);
    await send([team]);
    const other = { ...qualified, startedAt: now - 360000 };
    await send([other], "Mac mini");
    await expect(page.locator(".pair .session-card")).toHaveCount(2);
    await expect(page.locator(".pair .info").first()).toHaveText("Delegating3 subagents12m");
    await expect(page.locator(".menu")).toHaveText(["MacBook", "Mac mini"]);
    await expect(page.locator(".pair .qualified")).toHaveText("Avatar Improvements (Piintosh)");
    await expect(page.locator(".pair .qualified span").last()).toHaveText(" (Piintosh)");
    await expect(page.locator(".pair .caption")).toHaveText(["MacBook", "Mac mini"]);
    await expect(page.locator(".pair .crew strong")).toHaveText(["Schema", "UI", "Tests"]);
    await snapshot("pair");
    const audio = {
      ...parent,
      key: "s2",
      name: "Audio export",
      phase: "reading",
      startedAt: now - 120000,
      subagents: 2,
    };
    await send([{ ...team, phase: "testing" }, audio]);
    await expect(page.locator(".compact h1")).toHaveText("3 sessions / 5 subagents");
    // Every subagent stays visible and acts out its own phase in the tray of its session.
    await expect(page.locator(".compact .crew")).toHaveCount(2);
    await expect(page.locator(".crew-3 strong")).toHaveText(["Schema", "UI", "Tests"]);
    await expect(page.locator(".crew-3 .thought")).toHaveCount(3);
    await expect(page.locator(".crew-2 strong")).toHaveText(["Helper 1", "Helper 2"]);
    await send([
      { ...team, phase: "testing" },
      { ...audio, subagents: 12 },
    ]);
    await expect(page.locator(".crew-8 .helper")).toHaveCount(7);
    await expect(page.locator(".crew-8 .more")).toHaveText("+5");
    await send([{ ...team, phase: "testing" }, audio]);
    await expect(page.locator(".crew-2 .helper")).toHaveCount(2);
    await expect(page.locator('.compact [data-device="macintosh"]')).toHaveCount(1);
    await expect(page.locator('.compact .session-mac [data-device="macbook"]')).toHaveCount(2);
    await page.clock.fastForward(900);
    await expect(page.locator(".compact .session-mac .tick")).toHaveCount(3);
    // From three sessions on, neighbors share one label along the edge.
    await expect(page.locator(".caption")).toHaveCount(0);
    await expect(page.locator(".edge")).toHaveText(["MacBook", "Mac mini"]);
    const [shared, single] = await page
      .locator(".instance")
      .evaluateAll((parts) => parts.map((part) => part.clientHeight));
    expect(Math.abs(shared! - 2 * single!)).toBeLessThan(6);
    await snapshot("compact");
    const extra = [3, 4, 5].map((i) => ({ ...parent, key: `s${i}`, name: `Job ${i}` }));
    await send([team, audio, ...extra.slice(0, 1)]);
    await expect(page.locator(".compact .session-card")).toHaveCount(4);
    await send([team, audio, ...extra]);
    await expect(page.locator(".scroll-bar")).toHaveAttribute("title", "Page 1 of 2");
    await page.clock.fastForward(10001);
    await expect(page.locator(".scroll-bar")).toHaveAttribute("title", "Page 2 of 2");
    await expect(page.getByText("Avatar Improvements")).toBeVisible();
    await send([]);
    await send([], "Mac mini");
    await expect(page.locator(".rest time")).toBeVisible();
    await send([{ ...parent, phase: "tools" }]);
    await expect(page.locator(".engine")).toBeVisible();
    await snapshot("engine");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await send([{ ...parent, phase: "thinking" }]);
    await expect(page.locator(".focus")).toHaveCSS("animation-name", "ponder");
    await send([{ ...parent, phase: "editing" }]);
    await page.clock.fastForward(900);
    await expect(page.locator(".tap")).toHaveCount(2);
    // The caret stays at the end of the line while it is deleted and retyped.
    const edits = await page.locator(".portrait").evaluate((svg) =>
      [100, 800, 1600, 2400, 3150].map((ms) => {
        for (const animation of svg.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = ms;
        }
        const [text, caret] = [".retyped", ".caret"].map(
          (selector) => new DOMMatrix(getComputedStyle(svg.querySelector(selector)!).transform),
        );
        return [Math.round(text!.a * 27), Math.round(caret!.e)];
      }),
    );
    expect(edits.every(([width, caret]) => width === caret)).toBe(true);
    expect(edits[0]).toEqual([27, 27]);
    expect(edits[2]).toEqual([0, 0]);
    expect(edits[4]).toEqual([27, 27]);
    await send([{ ...parent, phase: "searching" }]);
    await page.clock.fastForward(900);
    await expect(page.locator(".inspect")).toHaveCSS("animation-name", "inspect");
    await send([{ ...parent, phase: "reading" }]);
    await send([{ ...parent, phase: "tools" }]);
    await page.clock.fastForward(900);
    await expect(page.locator(".ratchet")).toHaveCSS("animation-name", "turn");
    await expect(page.locator(".engine")).toBeVisible();
    await expect(page.locator(".sweat")).toHaveCSS("animation-name", "drip");
    await expect(page.locator(".piston")).toHaveCount(3);
    await expect(page.locator(".flywheel")).toHaveCSS("animation-name", "flywheel");
    await expect(page.locator(".puff").first()).toHaveCSS("animation-name", "puff");
    // The bolt advances with the wrench and stays put as the handle resets.
    const stroke = await page.locator(".portrait").evaluate((svg) => {
      const handle = svg.querySelector(".ratchet")!;
      const bolt = svg.querySelector(".bolt")!;
      const sample = (ms: number) => {
        for (const animation of svg.getAnimations({ subtree: true })) {
          animation.pause();
          animation.currentTime = ms;
        }
        return [
          getComputedStyle(handle).transform,
          getComputedStyle(bolt).transform,
          getComputedStyle(svg.querySelector(".squint")!).opacity,
          getComputedStyle(svg.querySelector(".sweat")!).transform,
        ];
      };
      return { start: sample(0), pull: sample(650), reset: sample(1150) };
    });
    expect(stroke.pull[0]).not.toBe(stroke.start[0]);
    expect(stroke.pull[1]).not.toBe(stroke.start[1]);
    expect(stroke.reset[0]).not.toBe(stroke.pull[0]);
    expect(stroke.reset[1]).toBe(stroke.pull[1]);
    expect(stroke.pull[2]).toBe("1");
    expect(stroke.reset[2]).toBe("0");
    expect(stroke.pull[3]).not.toBe(stroke.start[3]);
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(page.locator(".sweat")).toHaveCSS("animation-name", "none");
    await expect(page.locator(".squint")).toHaveCSS("opacity", "1");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await send([{ ...parent, phase: "compacting" }]);
    await page.clock.fastForward(900);
    await expect(page.locator(".squish")).toHaveCSS("animation-name", "pack");
    await client.callTool({
      name: "report_activity",
      arguments: {
        machine: "MacBook",
        state: "idle",
        sessions: [],
        answered: [{ key: "s1", name: "Cover images" }],
      },
    });
    await expect(page.locator(".celebration")).toContainText("Cover images answered");
    await page.clock.fastForward(3100);
    await expect(page.locator(".rest time")).toBeVisible();
    for (const [state, title] of [
      ["waiting", "Needs you"],
      ["error", "Session failed"],
    ] as const) {
      await client.callTool({ name: "report_activity", arguments: { machine: "Mac mini", state } });
      await expect(page.locator("h1")).toHaveText(title);
      if (state === "waiting") {
        await expect(page.locator(".wave")).toHaveCSS("animation-name", "wave-hand");
      }
    }
    const activity = `${"Long name ".repeat(6)}(Piintosh)`;
    await client.callTool({
      name: "report_activity",
      arguments: { machine: "Mac mini", state: "error", activity },
    });
    await expect(page.locator(".dialog .qualified span")).toHaveText([/^Long/, " (Piintosh)"]);
    hub.kill();
    await expect(page.locator("h1")).toHaveText("Offline");
  } finally {
    hub.kill();
    await client.close();
  }
});

test("typing and engine work are audible, add up and fall silent when the work changes", async ({
  page,
}) => {
  const hub = spawn(process.execPath, ["dist/index.mjs"], {
    cwd: "../../apps/hub",
    env: { ...process.env, PORT: "0" },
    stdio: ["ignore", "pipe", "inherit"],
  });
  const client = new Client({ name: "sound-test", version: "1" });
  try {
    const [line] = await once(hub.stdout, "data", { signal: AbortSignal.timeout(8000) });
    const port = /port (\d+)/u.exec(String(line))?.[1];
    if (!port) {
      throw new Error("Missing port");
    }
    const base = `http://127.0.0.1:${port}`;
    await client.connect(new StreamableHTTPClientTransport(new URL("/mcp", base)));
    const send = async (phases: string[]) => {
      const sessions = phases.map((phase, i) => ({ key: String(i), phase, subagents: 0 }));
      const response = await client.callTool({
        name: "report_activity",
        arguments: { machine: "MacBook", state: "working", active: sessions.length, sessions },
      });
      expect(response.isError).not.toBe(true);
    };
    // Count scheduled key presses and releases at the browser's audio boundary.
    let heard = 0;
    let beats = 0;
    page.on("console", (message) => {
      heard += Number(message.text() === "sample");
      beats += Number(message.text() === "beat");
    });
    await page.addInitScript(() => {
      window.AudioBufferSourceNode = class extends AudioBufferSourceNode {
        override start(...args: Parameters<AudioBufferSourceNode["start"]>) {
          console.debug("sample");
          super.start(...args);
        }
      };
      window.OscillatorNode = class extends OscillatorNode {
        override start(when?: number) {
          console.debug("beat");
          super.start(when);
        }
      };
    });
    const strokes = () => heard;
    const during = async (ms: number) => {
      const before = strokes();
      await page.waitForTimeout(ms);
      return strokes() - before;
    };
    await send(["thinking"]);
    await page.goto(base);
    await page.mouse.click(5, 5);
    await expect(page.locator(".thought").first()).toBeVisible();
    expect(await during(700)).toBe(0);
    await send(["working"]);
    await expect.poll(strokes).toBeGreaterThan(0);
    const one = await during(4000);
    // Six sessions span two pages; the hidden page is heard too.
    await send(Array.from({ length: 6 }, () => "working"));
    await expect(page.locator(".session-card")).toHaveCount(3);
    await page.waitForTimeout(500);
    expect(await during(4000)).toBeGreaterThan(one * 2.5);
    await send(["editing"]);
    await expect(page.locator(".document")).toBeVisible();
    await page.waitForTimeout(500);
    expect(await during(3000)).toBeGreaterThan(0);
    expect(beats).toBe(0);
    await send(["tools"]);
    await expect(page.locator(".engine")).toBeVisible();
    await page.waitForTimeout(500);
    const before = beats;
    await page.waitForTimeout(3600);
    // Three strokes of twelve beats, give or take the one being scheduled.
    expect(beats - before).toBeGreaterThanOrEqual(24);
    expect(beats - before).toBeLessThanOrEqual(48);
    await send(["reading"]);
    await expect(page.locator(".leaf")).toBeVisible();
    await page.waitForTimeout(1000);
    const finished = beats;
    expect(await during(1500)).toBe(0);
    expect(beats).toBe(finished);
    // A returning subagent is silent. A finished session dings once: six partials and a tap.
    const report = async (args: Record<string, unknown>) => {
      const call = { name: "report_activity", arguments: { machine: "MacBook", ...args } };
      expect((await client.callTool(call)).isError).not.toBe(true);
    };
    const returned = [{ key: "h", name: "Schema", outcome: "idle" }];
    await report({
      state: "working",
      sessions: [{ key: "0", phase: "reading", subagents: 0, returned }],
    });
    await expect(page.locator(".notice")).toBeVisible();
    expect(await during(600)).toBe(0);
    expect(beats).toBe(finished);
    const quiet = strokes();
    await report({ state: "idle", sessions: [], answered: [{ key: "0", name: "Build" }] });
    await expect(page.locator(".celebration")).toBeVisible();
    await expect.poll(() => beats - finished).toBe(6);
    await report({ state: "idle", sessions: [] });
    await page.waitForTimeout(600);
    expect(beats - finished).toBe(6);
    expect(strokes() - quiet).toBe(1);
  } finally {
    hub.kill();
    await client.close();
  }
});
