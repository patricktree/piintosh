# Piintosh system

```mermaid
flowchart LR
  Pi[Pi Roam selection] --> Publisher
  Publisher -->|MCP over HTTPS| Serve[Tailscale Serve]
  Browser -->|HTTPS| Serve
  Serve -->|Docker network| Hub
  Hub -->|SSE snapshots via Serve| Browser
```

The native server facet watches session attention under Global. It counts working sessions, not subagents. Work takes precedence over the most recent new failure, requests for attention and idle. The publisher tracks transitions into failure by session ID locally. The first snapshot is a silent baseline because Pi’s `touchedAt` records the last message, not the failure time. A new failure expires 60 seconds from observation or earlier on recovery. A timer refreshes the report at expiry even between heartbeats. Unavailable attention information is not inferred. Publishers send changes immediately and refresh every 15 seconds. The publisher puts one working session name in the existing `activity` field and advances on each heartbeat. During a failure alert it includes only the affected session name, not IDs or error details. Name changes trigger reports even if the count stays the same. The hub measures offline time independently of publisher clocks.

`POST /mcp` is a stateless Streamable HTTP endpoint with one tool, `report_activity`. `GET /events` streams complete arrays on connection, on changes, at expiry and at least every 15 seconds. The browser reconnects and replaces its state. `GET /health` checks the HTTP process, not publisher availability. `GET /` serves the production bundle. The local hub defaults to loopback; Docker binds all container interfaces but has no published host ports.

## Automatic desk

The optional `sessions` array replaces the whole working set on each report. When present it must agree with the state and any `active` count. The publisher omits it above 100 working sessions. A missing array produces a single aggregate card, never synthetic session rows. The publisher assigns local keys per working stretch. The browser scopes them to the reporting machine. Elapsed time is measured from the first observed work, not the creation of the session.

The publisher reads `Locate` for visible sessions (up to 100), using only the nearest `pi.coding.project` name when present. It refreshes on changes and heartbeats. The optional `sessions[].project` and `name` labels are individually cleaned and bounded to 100 characters. The desk shows `Session (Project)`, shortening the session first. Classic and transient session alerts use a combined 100-character label. Missing projects fall back to session names, never folder names or raw paths.

The selection supplies the busy conversation count. The session's own busy conversations are subtracted, the rest are helpers. While a session works, the publisher also watches server-side conversation and registered subagent lists. Up to eight busy helpers have individual details. Missing details yield generic numbered slots. Only broad phases leave the server; a tool invocation alone does not establish that tests are running. The publisher always includes available names for working sessions, reported helpers and the session shown in a failure or waiting alert. An observed busy helper transitioning to idle or failed can produce a one-report `returned` entry. The browser ignores initial snapshots for notifications, prioritizes failures and shows one notice for three seconds. Transitions may coalesce or be missed when the parent stops. No success is inferred.

The browser excludes offline machines and groups all live work before choosing the layout. With no work, errors take priority over waiting and the sleep clock. A disconnected feed clears the desk. The page timer runs only for more than four cards and is independent of heartbeats. Reduced motion disables avatar and envelope animation, not automatic paging. `/?classic` retains the interactive aggregate view.

## Activity poses

The publisher maps explicit tool names locally to a bounded phase, including `searching`. It cannot see inside a shell command or code-mode call and uses `tools` for unknown tools. The desk holds each working pose and its label together for at least 850 ms while mounted, keeping the latest change rather than queuing actions. Each helper has its own pose. A case-insensitive MacBook machine label selects a laptop chassis; this describes the reporting Pi, not necessarily its execution host.

For a session that leaves the working selection, the publisher can recheck facts once. A busy-to-idle main, unchanged main identity, zero busy conversations, no attention flag and an increased session final-answer timestamp allow a one-report `answered` event (up to eight temporary keys and optional names). The desk requires a corresponding previously live session and never replays an initial snapshot. It shows a brief banner during other work or a bounce before the sleep clock. An answer is not a success verdict. As with other additions to the strict report schema, upgrade the hub and reload displays before updating publishers.

## Work sounds

The desk mounts one silent component per working session and helper, independent of pagination, using the same held pose as the avatars. `working` and `editing` type on a keyboard, one word at a time. `tools` runs an engine: a synthesized hum plus recorded wrench sounds, in strokes as long as the wrench animation. Other poses are silent. An observed `answered` event strikes a short bell, once per session and never for helpers, failures or the first snapshot. Unidentified helpers and legacy session counts are drawn typing and therefore heard typing.

All sounds share one Web Audio context and the bundled `button-sounds` recordings. Stretches are scheduled back to back on the audio clock. A limiter catches coinciding peaks without levelling out the total. Nothing is queued while the browser blocks audio, and failing to load sound never affects the display. No activity data is involved beyond what the desk already receives.
