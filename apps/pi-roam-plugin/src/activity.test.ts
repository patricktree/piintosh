import { expect, it, vi } from "vitest";
import { configuration, publish, summarize } from "./activity.ts";
import { mcp } from "./mcp.ts";

it("opts in explicitly and projects only aggregate facts", () => {
  expect(configuration({})).toBeUndefined();
  expect(configuration({ PIINTOSH_MACHINE: " A " })?.machine).toBe("A");
  expect(() =>
    configuration({ PIINTOSH_MACHINE: "A", PIINTOSH_MCP_URL: "http://example.org" }),
  ).toThrow(/HTTPS/);
  const rows = ["working", "working", "failed", "needs-you"].map((attention) => ({
    attention,
    name: "secret",
  }));
  expect(summarize("A", rows)).toEqual({ machine: "A", state: "working", active: 2 });
  expect(summarize("A", rows.slice(2)).state).toBe("error");
  expect(summarize("A", rows.slice(3)).state).toBe("waiting");
});

it("only shares opted-in working or failed names within the activity limit", () => {
  expect(configuration({ PIINTOSH_MACHINE: "A" })?.showNames).toBe(false);
  expect(configuration({ PIINTOSH_MACHINE: "A", PIINTOSH_SESSION_NAMES: "1" })?.showNames).toBe(
    true,
  );
  const failed = { attention: "failed", name: "Private" };
  expect(summarize("A", [failed])).not.toHaveProperty("activity");
  const working = { attention: "working", name: "  Test\n\u202e name " };
  expect(summarize("A", [failed, working], 0).activity).toBe("Test name");
  expect(summarize("A", [{ ...working, name: "a".repeat(98) + "😀more" }], 0).activity).toBe(
    "a".repeat(98) + "…",
  );
});

it("reports changes, suppresses duplicates, sends heartbeats and stops on unload", async () => {
  vi.useFakeTimers();
  const stop = new AbortController();
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let change: (() => void) | undefined;
  let rows: { row: string; attention: string; name: string }[] = [];
  const run = publish("A", stop.signal, {
    showNames: true,
    subscribe: (fn) => {
      change = fn;
    },
    snapshot: async () => rows,
    send,
  });
  try {
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith({ machine: "A", state: "idle", active: 0 });
    rows = [{ row: "one", attention: "working", name: "Build" }];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith({
      machine: "A",
      state: "working",
      active: 1,
      activity: "Build",
    });
    change?.();
    await vi.advanceTimersByTimeAsync(14997);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(3);
    rows = [{ row: "one", attention: "working", name: "Review" }];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "working",
      active: 1,
      activity: "Review",
    });
    rows.push({ row: "two", attention: "working", name: "Deploy" });
    change?.();
    await vi.advanceTimersByTimeAsync(15000);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "working",
      active: 2,
      activity: "Deploy",
    });
    rows = [];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0 });
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});

it("ignores existing failures, expires new alerts between heartbeats and can alert again", async () => {
  vi.useFakeTimers({ now: 0 });
  const stop = new AbortController();
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let change: (() => void) | undefined;
  const old = { row: "past", attention: "failed", name: "Old" };
  const failed = { row: "a", attention: "failed", name: "Build" };
  const waiting = { row: "b", attention: "needs-you", name: "Review" };
  let rows = [old];
  const run = publish("A", stop.signal, {
    showNames: true,
    subscribe: (fn) => {
      change = fn;
    },
    snapshot: async () => rows,
    send,
  });
  try {
    await vi.advanceTimersByTimeAsync(1234);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0 });
    rows = [old, failed, waiting];
    change?.();
    await vi.advanceTimersByTimeAsync(59999);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "error",
      activity: "Build",
      active: 0,
    });
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "waiting", active: 0 });
    rows = [old, failed];
    change?.();
    await vi.advanceTimersByTimeAsync(15000);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0 });
    rows = [{ ...failed, attention: "working" }];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    rows = [failed];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "error",
      activity: "Build",
      active: 0,
    });
    rows.push({ ...failed, row: "c", name: "Publish" });
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "error",
      activity: "Publish",
      active: 0,
    });
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});

it("initializes MCP, sends the exact tool arguments and reconnects after errors", async () => {
  const calls: string[] = [];
  const report = summarize("A", []);
  const send = mcp(
    new URL("http://localhost/mcp"),
    new AbortController().signal,
    async (_, options) => {
      if (typeof options?.body !== "string") {
        throw new Error("Missing body");
      }
      const { id, method, params } = JSON.parse(options.body);
      calls.push(method);
      if (method === "initialize") {
        return Response.json(
          { jsonrpc: "2.0", id, result: { protocolVersion: "2025-06-18" } },
          { headers: { "Mcp-Session-Id": "test" } },
        );
      }
      expect(new Headers(options?.headers).get("Mcp-Session-Id")).toBe("test");
      if (!id) {
        return new Response(null, { status: 202 });
      }
      expect(params).toEqual({ name: "report_activity", arguments: report });
      return Response.json({ jsonrpc: "2.0", id, result: { isError: calls.length === 3 } });
    },
  );
  await expect(send(report)).rejects.toThrow("MCP call unsuccessful");
  await send(report);
  await send(report);
  const start = ["initialize", "notifications/initialized", "tools/call"];
  expect(calls).toEqual([...start, ...start, "tools/call"]);
});
