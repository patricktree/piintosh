# Piintosh Activity

A native Pi Roam v1 server plugin that publishes session and subagent activity to the Piintosh hub. No worker installation, agent instructions, MCP configuration in Pi or open browser tab required.

**Before installing or upgrading:** a configured publisher always shares available session and subagent names. Older name-sharing settings no longer apply. Only enable the publisher where everyone with hub access may see these labels.

## Install on each Pi Roam server

1. From the repository root with dependencies installed, run `pnpm --filter @piintosh/pi-roam-plugin build`. The installable folder is `apps/pi-roam-plugin/dist/`, not the source directory. The bundle includes its dependencies except for the API modules supplied by Pi Roam.
2. Set `PIINTOSH_MACHINE` to a unique pseudonym (1–48 characters) in the **Pi Roam server process** environment. If absent or blank, nothing is sent. Set `PIINTOSH_MCP_URL` to override `https://piintosh.oberhasli-universe.ts.net/mcp` (HTTPS or HTTP loopback only). Use a trusted Piintosh endpoint with JSON responses to MCP requests; no authentication token is sent. Ensure the server has network access to the hub.
3. Restart the server with those variables. In **Plugins → Add plugin**, select the built folder on the server, enable Piintosh Activity with Sessions, then **Apply**. Alternatively use `pi-roam plugin install ./apps/pi-roam-plugin/dist` from the repository root. Keep the folder in place. Rebuild and Apply for updates; restart for environment changes.
4. Check for an idle row on the dashboard, start work in two sessions, then stop both. Check that the count returns to zero. A failed request logs a generic warning and retries on a change or heartbeat. Disable and Apply to stop publishing; the hub marks the machine offline after its timeout.

## Scope and privacy

The server watches Pi Roam's live `SelectionList` of session workspaces under Global, including nested workspaces and sessions across users. Enable only with permission to share this activity. The machine represents this Pi server, not a session's selected execution host. `active` counts working sessions (not individual subagents), capped at 10,000. Working takes priority over the newest recent failure (`error`), then `needs-you` (`waiting` if provided by Pi), then idle. Each new failure is eligible for 60 seconds from detection. The publisher ignores failures already present at startup. Recovery clears the alert early; heartbeats never renew it. This does not resolve or archive the session in Pi Roam. The plugin does not infer sleep or waiting from inactivity.

The publisher sends `machine`, `state`, `active` and `sessions` to `report_activity` on startup, changes and every 15 seconds, plus normal MCP client metadata during initialization. Update the hub first so it accepts the new field. `sessions` is empty without work and omitted above 100 working sessions (aggregate fallback). Network requests time out after 10 seconds and are cancelled when the facet unloads.

- Each working session gets a temporary key, time first observed working, broad phase and foreground helper count (Pi's busy conversations minus the main if busy, capped at 10,000). A session with an idle main and busy helpers is still working.
- While working, the plugin watches the server's `AgentKind` conversation and subagent lists via `SessionAccess`. It does not start workers. It sends details for up to eight busy registered helpers (temporary key and phase). If lists are unavailable, the selection still supplies counts. Phases reflect reported steps; `read`, `edit` and `write` are mapped to broad categories. At most eight previously busy helpers observed becoming idle or failed appear in `returned` for one update while the session is still working. Disappearing or stopped helpers do not imply success. Updates can coalesce; this is not an event log.
- This reveals work timing, concurrency and kinds of work. Keys are local counters for the current publisher, not Pi identifiers. No raw session or conversation IDs, transcripts, paths, prompts, tool names or arguments, or failure details are sent.

Reports include available working session names, reported helper names and the affected session name during a failure or waiting alert. The legacy `activity` label still rotates working names every 15 seconds. Labels are cleaned and limited to 100 characters. **Names may contain sensitive information, including text from a first message**, visible to everyone with hub access. The last report remains readable via `/events` until replaced or the hub restarts, even offline. Disable the publisher to stop reporting.

Run `pnpm --filter @piintosh/pi-roam-plugin test` for offline tests. The local declarations describe the subset of virtual Pi API imports used here; they do not replace a smoke test in a disposable Pi Roam installation.
