import { serveStatic } from "@hono/node-server/serve-static";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { reportSchema } from "@piintosh/activity-contracts";
import { Hono } from "hono";
import { ActivityHub } from "./activity.js";

async function handleMcp(request: Request, hub: ActivityHub) {
  // Stateless transports handle exactly one request. Only the activity is shared.
  const server = new McpServer({ name: "piintosh-hub", version: "1.0.0" });
  server.registerTool(
    "report_activity",
    {
      description:
        "Replace one machine’s activity. Optional sessions lists all working parents with active helper counts. Use ephemeral opaque keys, not Pi IDs. Refresh every 15 seconds.",
      inputSchema: reportSchema,
    },
    (report) => {
      hub.report(report);
      return { content: [{ type: "text", text: "Activity recorded." }] };
    },
  );
  const transport = new WebStandardStreamableHTTPServerTransport({
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

function events(hub: ActivityHub) {
  const encoder = new TextEncoder();
  let unsubscribe: () => void;
  let pending = false;
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      unsubscribe = hub.subscribe((snapshot) => {
        // A slow reader only needs the latest snapshot, not an unbounded queue.
        pending = controller.desiredSize === 0;
        if (!pending) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`));
        }
      });
    },
    pull(controller) {
      if (pending) {
        pending = false;
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(hub.snapshot())}\n\n`));
      }
    },
    cancel() {
      unsubscribe();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

export function createApp(webRoot = process.env["WEB_ROOT"] ?? "../web-app/dist") {
  const app = new Hono();
  const hub = new ActivityHub();
  app.get("/health", (c) => c.json({ ok: true }));
  app.get("/events", (c) => (c.req.method === "HEAD" ? c.body(null) : events(hub)));
  app.post("/mcp", (c) => {
    const origin = c.req.header("origin");
    const site = c.req.header("sec-fetch-site");
    if (
      (origin !== undefined && origin !== new URL(c.req.url).origin) ||
      site === "cross-site" ||
      site === "same-site"
    ) {
      return c.text("Cross-origin writes are not allowed", 403);
    }
    return handleMcp(c.req.raw, hub);
  });
  app.all("/mcp", (c) => c.body(null, 405, { Allow: "POST" }));
  app.get("*", serveStatic({ root: webRoot }));
  return app;
}
