import { serve } from "@hono/node-server";
import { createApp } from "./app.js";

serve(
  {
    fetch: createApp().fetch,
    hostname: process.env["HOST"] ?? "127.0.0.1",
    port: Number(process.env["PORT"] ?? 1984),
  },
  (info) => {
    console.log(`Piintosh hub listening on port ${info.port}`);
  },
);
