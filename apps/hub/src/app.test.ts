import { once } from "node:events";
import { serve } from "@hono/node-server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { expect, it } from "vitest";
import { createApp } from "./app.js";

it("accepts a real stateless MCP client and pushes validated reports as default SSE messages", async () => {
  const app = createApp(".");
  const server = serve({ fetch: app.fetch, hostname: "127.0.0.1", port: 0 });
  const client = new Client({ name: "hub-test", version: "1.0.0" });
  try {
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") {
      throw new Error("Expected TCP listener");
    }
    const transport = new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${address.port}/mcp`),
    );
    await client.connect(transport);
    expect(transport.sessionId).toBeUndefined();
    expect((await client.listTools()).tools.map((tool) => tool.name)).toEqual(["report_activity"]);

    const response = await app.request("/events");
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    const reader = response.body!.getReader();
    const next = async () => {
      const frame = new TextDecoder().decode((await reader.read()).value);
      expect(frame).toMatch(/^data: \[.*\]\n\n$/);
      return JSON.parse(frame.slice(6));
    };
    try {
      expect(await next()).toEqual([]);
      const report = { machine: "desk", state: "working", activity: "Testing", active: 1 };
      const call = (args: Record<string, unknown>) =>
        client.callTool({ name: "report_activity", arguments: args });
      expect((await call({ ...report, active: -1 })).isError).toBe(true);
      expect((await call(report)).isError).not.toBe(true);
      const first = { ...report, online: true, lastSeen: expect.any(Number) };
      expect(await next()).toEqual([first]);
      const other = { machine: "mini", state: "idle" };
      await call(other);
      expect(await next()).toEqual([
        first,
        { ...other, online: true, lastSeen: expect.any(Number) },
      ]);
      const row = {
        key: "1",
        name: "Build",
        subagents: 1,
        helpers: [{ key: "2", phase: "reading" }],
      };
      const detailed = { ...report, sessions: [row] };
      expect((await call({ ...detailed, active: 2 })).isError).toBe(true);
      expect((await call({ ...detailed, active: 2, sessions: [row, row] })).isError).toBe(true);
      expect((await call({ ...report, sessions: [{ ...row, subagents: 0 }] })).isError).toBe(true);
      expect((await call({ ...report, sessions: [{ ...row, detail: "private" }] })).isError).toBe(
        true,
      );
      expect((await call(detailed)).isError).not.toBe(true);
      expect(await next()).toMatchObject([detailed, other]);
      await call({ machine: "desk", state: "idle" });
      expect((await next())[0]).not.toHaveProperty("sessions");
    } finally {
      await reader.cancel();
    }
  } finally {
    await client.close();
    server.close();
  }
});

it("exposes health and rejects cross-origin writes before parsing MCP", async () => {
  const app = createApp(".");
  expect(await (await app.request("/health")).json()).toEqual({ ok: true });
  expect((await app.request("/mcp")).status).toBe(405);
  for (const origin of ["null", "https://other.example"]) {
    const response = await app.request("/mcp", { method: "POST", headers: { origin } });
    expect(response.status).toBe(403);
  }
});
