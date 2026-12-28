import { expect, it, vi } from "vitest";
import {
  configuration,
  publish,
  sessionProjection,
  summarize,
  type SessionRow,
} from "./activity.ts";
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
  vi.useFakeTimers({ now: 0 });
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
    expect(send).toHaveBeenCalledWith({ machine: "A", state: "idle", active: 0, sessions: [] });
    rows = [{ row: "one", attention: "working", name: "Build" }];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith({
      machine: "A",
      state: "working",
      active: 1,
      activity: "Build",
      sessions: [{ key: "1", startedAt: 1, subagents: 0, phase: "working", name: "Build" }],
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
      sessions: [{ key: "1", startedAt: 1, subagents: 0, phase: "working", name: "Review" }],
    });
    rows.push({ row: "two", attention: "working", name: "Deploy" });
    change?.();
    await vi.advanceTimersByTimeAsync(15000);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "working",
      active: 2,
      activity: "Deploy",
      sessions: [
        { key: "1", startedAt: 1, subagents: 0, phase: "working", name: "Review" },
        { key: "2", startedAt: 15001, subagents: 0, phase: "working", name: "Deploy" },
      ],
    });
    rows = [];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0, sessions: [] });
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
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0, sessions: [] });
    rows = [old, failed, waiting];
    change?.();
    await vi.advanceTimersByTimeAsync(59999);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "error",
      activity: "Build",
      active: 0,
      sessions: [],
    });
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "waiting",
      active: 0,
      sessions: [],
    });
    rows = [old, failed];
    change?.();
    await vi.advanceTimersByTimeAsync(15000);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0, sessions: [] });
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
      sessions: [],
    });
    rows.push({ ...failed, row: "c", name: "Publish" });
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({
      machine: "A",
      state: "error",
      activity: "Publish",
      active: 0,
      sessions: [],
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

function helper(conversation: string, kind = "busy", step = "tools") {
  return {
    conversation,
    name: "Private\nHelper",
    location: "/secret",
    run: {
      kind,
      detail: "secret",
      work: { startedAt: 12, step: { kind: step, names: ["read", "secret"] } },
    },
  };
}
const parent = {
  row: "private-session",
  attention: "working",
  name: "Private session",
  summary: { run: "busy", busy: 2, main: "private-main" },
  main: helper("private-main", "busy", "thinking"),
  helpers: [helper("private-child")],
};

it("projects only whitelisted busy facts and opt-in labels, including idle mains with helpers", () => {
  const project = sessionProjection(false);
  expect(project([parent], 100)).toEqual([
    {
      key: "1",
      startedAt: 100,
      phase: "thinking",
      subagents: 1,
      helpers: [{ key: "2", phase: "reading" }],
    },
  ]);
  const delegated = { ...parent, summary: { ...parent.summary, run: "idle" }, helpers: undefined };
  expect(project([delegated], 101)).toEqual([
    { key: "1", startedAt: 100, phase: "delegating", subagents: 2 },
  ]);
  expect(project([], 102)).toEqual([]);
  expect(project([parent], 103)?.[0]).toMatchObject({ key: "3", startedAt: 103 });
  expect(sessionProjection(true)([parent], 100)?.[0]).toMatchObject({
    name: "Private session",
    helpers: [{ name: "Private Helper" }],
  });
});

it("only emits observed busy to idle or failed returns once, never stopped or missing", () => {
  const project = sessionProjection(false);
  const many = {
    ...parent,
    summary: { ...parent.summary, busy: 5 },
    helpers: ["a", "b", "c", "d"].map((id) => helper(id)),
  };
  project([many], 1);
  const done = { ...many, summary: { ...parent.summary, busy: 1 } };
  project([done], 2);
  const snapshot = {
    ...done,
    helpers: [
      helper("a", "idle"),
      helper("b", "failed"),
      helper("c", "stopped"),
      helper("unseen", "failed"),
    ],
  };
  expect(project([snapshot], 3)?.[0]).toEqual({
    key: "1",
    startedAt: 1,
    phase: "thinking",
    subagents: 0,
    returned: [
      { key: "2", outcome: "idle" },
      { key: "3", outcome: "failed" },
    ],
  });
  expect(project([snapshot], 4)?.[0]).not.toHaveProperty("returned");
});

it("caps details, falls back to aggregate above 100 and keeps all working sessions otherwise", () => {
  const project = sessionProjection(false);
  const helpers = Array.from({ length: 10 }, (_, i) => helper(String(i)));
  const many = Array.from({ length: 101 }, (_, i) => ({
    ...parent,
    row: String(i),
    summary: { ...parent.summary, busy: 12345 },
    helpers,
  }));
  expect(project(many, 1)).toBeUndefined();
  const sessions = project(many.slice(1), 2);
  expect(sessions).toHaveLength(100);
  expect(sessions?.[0]?.subagents).toBe(10000);
  expect(sessions?.[0]?.helpers).toHaveLength(8);
});

it("publishes a helper step or session swap even with identical aggregates", async () => {
  vi.useFakeTimers({ now: 0 });
  const stop = new AbortController();
  let row: SessionRow = parent;
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let change: (() => void) | undefined;
  const run = publish("A", stop.signal, {
    showNames: false,
    subscribe(fn) {
      change = fn;
    },
    snapshot: async () => [row],
    send,
  });
  try {
    await vi.advanceTimersByTimeAsync(1);
    row = { ...row, helpers: [helper("private-child", "busy", "compacting")] };
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    row = { ...row, row: "other" };
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send.mock.calls.map(([report]) => report.sessions?.[0]?.helpers?.[0])).toEqual([
      { key: "2", phase: "reading" },
      { key: "2", phase: "compacting" },
      { key: "4", phase: "compacting" },
    ]);
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});
