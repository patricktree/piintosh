# Piintosh system

```mermaid
flowchart LR
  Pi[Pi Roam selection] --> Publisher
  Publisher -->|MCP over HTTPS| Serve[Tailscale Serve]
  Browser -->|HTTPS| Serve
  Serve -->|Docker network| Hub
  Hub -->|SSE snapshots via Serve| Browser
```

The native server facet watches session attention under Global. It counts working sessions, not subagents. Work takes precedence over the most recent new failure, requests for attention and idle. The publisher tracks transitions into failure by session ID locally. The first snapshot is a silent baseline because Pi’s `touchedAt` records the last message, not the failure time. A new failure expires 60 seconds from observation or earlier on recovery. A timer refreshes the report at expiry even between heartbeats. Unavailable attention information is not inferred. Publishers send changes immediately and refresh every 15 seconds. With `PIINTOSH_SESSION_NAMES=1`, the publisher puts one working session name in the existing `activity` field and advances on each heartbeat. During a failure alert it includes only the affected session name, not IDs or error details. Name changes trigger reports even if the count stays the same. The hub measures offline time independently of publisher clocks.

`POST /mcp` is a stateless Streamable HTTP endpoint with one tool, `report_activity`. `GET /events` streams complete arrays on connection, on changes, at expiry and at least every 15 seconds. The browser reconnects and replaces its state. `GET /health` checks the HTTP process, not publisher availability. `GET /` serves the production bundle. The local hub defaults to loopback; Docker binds all container interfaces but has no published host ports.
