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

it("reports changes, suppresses duplicates, sends heartbeats and stops on unload", async () => {
  vi.useFakeTimers();
  const stop = new AbortController();
  const send = vi
    .fn<(report: ReturnType<typeof summarize>) => Promise<void>>()
    .mockResolvedValue(undefined);
  let change: (() => void) | undefined;
  let rows: { attention: string }[] = [];
  const run = publish("A", stop.signal, {
    subscribe: (fn) => {
      change = fn;
    },
    snapshot: async () => rows,
    send,
  });
  try {
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith({ machine: "A", state: "idle", active: 0 });
    rows = [{ attention: "working" }];
    change?.();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledWith({ machine: "A", state: "working", active: 1 });
    change?.();
    await vi.advanceTimersByTimeAsync(14997);
    expect(send).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(3);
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
