# Piintosh system

```mermaid
flowchart LR
  Pi[Pi Roam selection] --> Publisher
  Publisher -->|MCP over HTTPS| Serve[Tailscale Serve]
  Browser -->|HTTPS| Serve
  Serve -->|Docker network| Hub
  Hub -->|SSE snapshots via Serve| Browser
```

The native server facet watches session attention under Global. It counts working sessions, not subagents. Work takes precedence over failures, requests for attention and idle. Unavailable attention information is not inferred. Publishers send changes immediately and refresh every 15 seconds. With `PIINTOSH_SESSION_NAMES=1`, the publisher puts one working session name in the existing `activity` field and advances on each heartbeat. Name changes trigger reports even if the count stays the same. Timeouts are measured by the hub, not by publisher clocks.

`POST /mcp` is a stateless Streamable HTTP endpoint with one tool, `report_activity`. `GET /events` streams complete arrays on connection, on changes, at expiry and at least every 15 seconds. The browser reconnects and replaces its state. `GET /health` checks the HTTP process, not publisher availability. `GET /` serves the production bundle. The local hub defaults to loopback; Docker binds all container interfaces but has no published host ports.
