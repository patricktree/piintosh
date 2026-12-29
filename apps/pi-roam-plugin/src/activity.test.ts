import { expect, it, vi } from "vitest";
import {
  configuration,
  projectLabel,
  publish,
  sessionProjection,
  summarize,
  type SessionRow,
} from "./activity.ts";
import { mcp } from "./mcp.ts";

it("requires a machine label and prioritizes working names over alerts", () => {
  expect(configuration({})).toBeUndefined();
  const hub = "https://hub.example.org/mcp";
  expect(configuration({ PIINTOSH_MACHINE: " A ", PIINTOSH_MCP_URL: hub })).toEqual({
    machine: "A",
    url: new URL(hub),
  });
  // No default endpoint: names must never go to a hub nobody chose.
  expect(() => configuration({ PIINTOSH_MACHINE: "A" })).toThrow(/PIINTOSH_MCP_URL/);
  expect(() =>
    configuration({ PIINTOSH_MACHINE: "A", PIINTOSH_MCP_URL: "http://example.org" }),
  ).toThrow(/HTTPS/);
  const rows = ["working", "working", "failed", "needs-you"].map((attention) => ({
    attention,
    name: "Build",
  }));
  expect(summarize("A", rows)).toEqual({
    machine: "A",
    state: "working",
    active: 2,
    activity: "Build",
  });
  expect(summarize("A", rows.slice(2)).state).toBe("error");
  expect(summarize("A", rows.slice(3)).state).toBe("waiting");
});

it("always includes available names, cleaned and limited to the activity limit", () => {
  const failed = { attention: "failed", name: "Private" };
  expect(summarize("A", [failed]).activity).toBe("Private");
  expect(summarize("A", [{ ...failed, name: " \n " }])).not.toHaveProperty("activity");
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
      activity: "Review",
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
  conversations: [helper("private-main", "busy", "thinking"), helper("private-child")],
  helpers: [helper("private-child")],
};

it.each([
  ["mcp__radius__webSearch", "searching"],
  ["mcp__radius__tools_webSearch_run", "searching"],
  ["pi__context__tools__search", "searching"],
  ["grep", "searching"],
  ["find", "searching"],
  ["test", "testing"],
  ["runTests", "testing"],
  ["mcp__local_ci__run_tests", "testing"],
  ["pi__subagents__tools__spawn", "delegating"],
  ["pi__subagents__tools__send", "delegating"],
  ["pi__subagents__tools__list", "tools"],
  ["pi__terminals__tools__send", "tools"],
  ["pi__context__tools__read", "reading"],
  ["bash", "tools"],
  ["codemode", "tools"],
  ["mcp__test__latest", "tools"],
  ["get_test_results", "tools"],
  ["mcp__ci__describe__test", "tools"],
])("maps explicit tool %s to %s for both main and helper", (tool, expected) => {
  const main = helper("private-main");
  const child = helper("private-child");
  main.run.work.step.names = [tool];
  child.run.work.step.names = [tool];
  const session = sessionProjection()(
    [{ ...parent, conversations: [main, child], helpers: [child] }],
    1,
  )?.[0];
  expect(session).toMatchObject({ phase: expected, helpers: [{ phase: expected }] });
});

it("prioritizes edits over concurrent search and read tools in either order", () => {
  const main = helper("private-main");
  const child = helper("private-child");
  main.run.work.step.names = ["read", "search", "write"];
  child.run.work.step.names = ["edit", "search", "read"];
  const session = sessionProjection()(
    [{ ...parent, conversations: [main, child], helpers: [child] }],
    1,
  )?.[0];
  expect(session).toMatchObject({ phase: "editing", helpers: [{ phase: "editing" }] });
});

it("projects only whitelisted busy facts and cleaned labels, including idle mains with helpers", () => {
  const project = sessionProjection();
  expect(project([parent], 100)).toEqual([
    {
      key: "1",
      name: "Private session",
      startedAt: 100,
      phase: "thinking",
      subagents: 1,
      helpers: [{ key: "2", name: "Private Helper", phase: "reading" }],
    },
  ]);
  const delegated = {
    ...parent,
    summary: { ...parent.summary, run: "idle" },
    conversations: undefined,
    helpers: undefined,
  };
  expect(project([delegated], 101)).toEqual([
    { key: "1", name: "Private session", startedAt: 100, phase: "delegating", subagents: 2 },
  ]);
  expect(project([], 102)).toEqual([]);
  expect(project([parent], 103)?.[0]).toMatchObject({ key: "3", startedAt: 103 });
});

it("only emits observed busy to idle or failed returns once, never stopped or missing", () => {
  const project = sessionProjection();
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
    name: "Private session",
    startedAt: 1,
    phase: "thinking",
    subagents: 0,
    returned: [
      { key: "2", name: "Private Helper", outcome: "idle" },
      { key: "3", name: "Private Helper", outcome: "failed" },
    ],
  });
  expect(project([snapshot], 4)?.[0]).not.toHaveProperty("returned");
});

it("caps details, falls back to aggregate above 100 and keeps all working sessions otherwise", () => {
  const project = sessionProjection();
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
      { key: "2", name: "Private Helper", phase: "reading" },
      { key: "2", name: "Private Helper", phase: "compacting" },
      { key: "4", name: "Private Helper", phase: "compacting" },
    ]);
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});

it("looks up dropped busy sessions once and only signals confirmed session answers", async () => {
  vi.useFakeTimers({ now: 0 });
  const stop = new AbortController();
  const summary = { ...parent.summary, busy: 1, answeredAt: 10 };
  const before = { ...parent, name: "  Build\n desk ", summary, helpers: [] };
  const idle = { ...summary, busy: 0, run: "idle", answeredAt: 11 };
  const cases = [
    idle,
    { ...idle, answeredAt: 10 },
    { ...idle, answeredAt: 9 },
    { ...idle, main: "other" },
    { ...idle, busy: 1 },
    { ...idle, run: "failed" },
    { ...idle, run: "stopped" },
    { ...idle, run: "busy" },
    { ...idle, answeredAt: "11" },
    null,
  ];
  let rows: SessionRow[] = [
    { ...before, attention: "failed", row: "old" },
    ...cases.map((_, i) => ({ ...before, row: `private-${i}` })),
    { ...before, row: "missing" },
    { ...before, row: "helpers-only", summary: { ...summary, run: "idle" } },
    { ...before, row: "no-baseline", summary: parent.summary },
    { ...before, row: "waiting" },
    { ...before, row: "still-working" },
  ];
  const factsOf = vi
    .fn<(ids: string[]) => Promise<{ row: string; attention: string; summary: unknown }[]>>()
    .mockResolvedValue(
      cases.map((value, i) => ({ row: `private-${i}`, attention: "none", summary: value })),
    );
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let change: (() => void) | undefined;
  const run = publish("A", stop.signal, {
    subscribe(callback) {
      change = callback;
    },
    snapshot: async () => rows,
    send,
    factsOf,
  });
  try {
    await vi.advanceTimersByTimeAsync(1);
    expect(factsOf).not.toHaveBeenCalled();
    rows = [
      { ...before, row: "waiting", attention: "needs-you" },
      { ...before, row: "still-working" },
    ];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(factsOf).toHaveBeenCalledWith([...cases.map((_, i) => `private-${i}`), "missing"]);
    const report = send.mock.calls.at(-1)?.[0];
    expect(report?.answered).toEqual([{ key: "1", name: "Build desk" }]);
    expect(report?.active).toBe(1);
    expect(JSON.stringify(report)).not.toContain("private-");
    await vi.advanceTimersByTimeAsync(15000);
    expect(send.mock.calls.at(-1)?.[0]).not.toHaveProperty("answered");
    expect(factsOf).toHaveBeenCalledTimes(1);
    factsOf.mockRejectedValueOnce(new Error("unavailable"));
    rows = [];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenLastCalledWith({ machine: "A", state: "idle", active: 0, sessions: [] });

    rows = Array.from({ length: 10 }, (_, i) => ({ ...before, name: "", row: `again-${i}` }));
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    const keys = send.mock.calls.at(-1)?.[0].sessions?.map(({ key }) => ({ key }));
    factsOf.mockResolvedValueOnce(
      rows.map(({ row }, i) => ({ row, attention: i === 0 ? "failed" : "none", summary: idle })),
    );
    rows = [];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send.mock.calls.at(-1)?.[0].answered).toEqual(keys?.slice(1, 9));
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});

it("takes only the nearest accessible project name, never a generic ancestor", () => {
  const project = { kind: "pi.coding.project", name: "Piintosh", present: true };
  const group = { kind: "pi.things.workspace", name: "Private group", present: true };
  expect(
    projectLabel({
      kind: "ready",
      path: [group, project, { ...project, name: " Nested\n Project " }, group],
    }),
  ).toBe("Nested Project");
  expect(projectLabel({ kind: "ready", path: [group] })).toBeUndefined();
  expect(
    projectLabel({ kind: "ready", path: [project, { ...project, present: false }] }),
  ).toBeUndefined();
  expect(projectLabel({ kind: "denied" })).toBeUndefined();
  expect(
    summarize("A", [{ attention: "failed", name: "Test", project: "Piintosh" }]).activity,
  ).toBe("Test (Piintosh)");
  const long = summarize("A", [
    { attention: "working", name: "A".repeat(100), project: "B".repeat(100) },
  ]).activity;
  expect(long).toHaveLength(100);
  expect(long).toMatch(/^A+… \(B+…\)$/);
});

it("shares the project and session separately, handles a rename and clears stale projects on lookup failure", async () => {
  vi.useFakeTimers({ now: 0 });
  const stop = new AbortController();
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let name = "Piintosh";
  const locate = vi.fn<() => Promise<Parameters<typeof projectLabel>[0]>>(async () => {
    if (!name) {
      throw new Error("unavailable");
    }
    return {
      kind: "ready" as const,
      path: [{ kind: "pi.coding.project", present: true, name, workspace: "private-id" }],
    };
  });
  const run = publish("Mac mini", stop.signal, {
    subscribe: () => {},
    snapshot: async () => [
      { ...parent, name: "Avatar Improvements" },
      { ...parent, row: "old", attention: "failed" },
    ],
    send,
    locate,
  });
  try {
    await vi.advanceTimersByTimeAsync(1);
    expect(locate).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({
      activity: "Avatar Improvements (Piintosh)",
      sessions: [
        { project: "Piintosh", name: "Avatar Improvements", helpers: [{ name: "Private Helper" }] },
      ],
    });
    expect(JSON.stringify(send.mock.calls)).not.toContain("private-id");
    name = "Desk";
    await vi.advanceTimersByTimeAsync(15000);
    expect(send.mock.calls.at(-1)?.[0].sessions?.[0]?.project).toBe("Desk");
    name = "";
    await vi.advanceTimersByTimeAsync(15000);
    expect(send.mock.calls.at(-1)?.[0].activity).toBe("Avatar Improvements");
    expect(send.mock.calls.at(-1)?.[0].sessions?.[0]).not.toHaveProperty("project");
  } finally {
    stop.abort();
    await run;
    vi.useRealTimers();
  }
});

it("only delegates while the session does nothing itself", () => {
  const child = helper("private-child");
  const working = (names: string[]) => {
    const main = helper("private-main");
    main.run.work.step.names = names;
    return main;
  };
  const phaseOf = (row: Partial<SessionRow>) =>
    sessionProjection()([{ ...parent, ...row }], 1)?.[0];
  const idle = { ...parent.summary, run: "idle", busy: 1 };

  expect(
    phaseOf({ summary: idle, conversations: [helper("private-main", "idle"), child] }),
  ).toMatchObject({ phase: "delegating", subagents: 1 });

  // A blocking subagent call beside other tools, in any order.
  for (const [names, expected] of [
    [["pi__subagents__tools__spawn"], "delegating"],
    [["pi__subagents__tools__spawn", "bash"], "tools"],
    [["edit", "pi__subagents__tools__send"], "editing"],
    [["pi__subagents__tools__spawn", "vitest"], "testing"],
  ] as const) {
    const conversations = [working([...names]), child];
    expect(phaseOf({ conversations })).toMatchObject({ phase: expected, subagents: 1 });
  }

  // The live list already knows about the run, the summary does not yet.
  expect(
    phaseOf({ summary: { ...idle, busy: 2 }, conversations: [working(["bash"]), child] }),
  ).toMatchObject({ phase: "tools", subagents: 1 });

  // Another conversation of the session is its own work, not a subagent.
  const other = helper("private-other", "busy", "thinking");
  const conversations = [helper("private-main", "idle"), other, child];
  expect(phaseOf({ summary: { ...idle, busy: 2 }, conversations })).toMatchObject({
    phase: "thinking",
    subagents: 1,
    helpers: [{ phase: "reading" }],
  });
  expect(
    phaseOf({ summary: idle, conversations: [helper("private-main", "idle"), other], helpers: [] }),
  ).toMatchObject({ phase: "thinking", subagents: 0 });
});
