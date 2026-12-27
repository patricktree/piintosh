import type { Report } from "@piintosh/activity-contracts";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

const version = "2025-06-18";

// Piintosh's Streamable HTTP endpoint uses JSON responses (no long-lived SSE stream).
export function mcp(url: URL, lifetime: AbortSignal, request: typeof fetch = fetch) {
  let ready = false;
  let session: string | null = null;
  let next = 0;
  return async (report: Report) => {
    const signal = AbortSignal.any([lifetime, AbortSignal.timeout(10000)]);
    async function post(method: string, params: unknown, id?: number) {
      const headers = new Headers({
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      });
      if (method !== "initialize") {
        headers.set("MCP-Protocol-Version", version);
      }
      if (session) {
        headers.set("Mcp-Session-Id", session);
      }
      const response = await request(url, {
        method: "POST",
        headers,
        signal,
        redirect: "error",
        body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
      });
      if (!response.ok || id === undefined) {
        await response.body?.cancel();
        if (!response.ok) {
          throw new Error("MCP request rejected");
        }
        return;
      }
      const reply: unknown = await response.json();
      if (
        !isRecord(reply) ||
        reply.jsonrpc !== "2.0" ||
        reply.id !== id ||
        reply.error ||
        !isRecord(reply.result) ||
        reply.result.isError
      ) {
        throw new Error("MCP call unsuccessful");
      }
      if (method === "initialize") {
        if (reply.result.protocolVersion !== version) {
          throw new Error("Unsupported MCP version");
        }
        session = response.headers.get("Mcp-Session-Id");
      }
    }
    try {
      if (!ready) {
        await post(
          "initialize",
          {
            protocolVersion: version,
            capabilities: {},
            clientInfo: { name: "piintosh.activity", version: "0.1.0" },
          },
          ++next,
        );
        await post("notifications/initialized", {});
        ready = true;
      }
      await post("tools/call", { name: "report_activity", arguments: report }, ++next);
    } catch (error) {
      ready = false;
      session = null;
      throw error;
    }
  };
}
