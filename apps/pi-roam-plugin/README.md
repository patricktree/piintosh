# Piintosh Activity

A native Pi Roam v1 server plugin that publishes aggregate session activity to the Piintosh hub. No worker installation, agent instructions, MCP configuration in Pi or open browser tab required.

## Install on each Pi Roam server

1. From the repository root with dependencies installed, run `pnpm --filter @piintosh/pi-roam-plugin build`. The installable folder is `apps/pi-roam-plugin/dist/`, not the source directory. The bundle includes its dependencies except for the API modules supplied by Pi Roam.
2. Set `PIINTOSH_MACHINE` to a unique pseudonym (1–48 characters) in the **Pi Roam server process** environment. If absent or blank, nothing is sent. Set `PIINTOSH_MCP_URL` to override `https://piintosh.oberhasli-universe.ts.net/mcp` (HTTPS or HTTP loopback only). Use a trusted Piintosh endpoint with JSON responses to MCP requests; no authentication token is sent. Ensure the server has network access to the hub.
3. Restart the server with those variables. In **Plugins → Add plugin**, select the built folder on the server, enable Piintosh Activity with Sessions, then **Apply**. Alternatively use `pi-roam plugin install ./apps/pi-roam-plugin/dist` from the repository root. Keep the folder in place. Rebuild and Apply for updates; restart for environment changes.
4. Check for an idle row on the dashboard, start work in two sessions, then stop both. Check that the count returns to zero. A failed request logs a generic warning and retries on a change or heartbeat. Disable and Apply to stop publishing; the hub marks the machine offline after its timeout.

## Scope and privacy

The server watches Pi Roam's live `SelectionList` of session workspaces under Global, including nested workspaces and sessions across users. Enable only with permission to share this aggregate. The machine represents this Pi server, not a session's selected execution host. `active` counts working sessions (not individual subagents), capped at 10,000. Working takes priority over the newest recent failure (`error`), then `needs-you` (`waiting` if provided by Pi), then idle. Each new failure is eligible for 60 seconds from detection. The publisher ignores failures already present at startup. Recovery clears the alert early; heartbeats never renew it. This does not resolve or archive the session in Pi Roam. The plugin does not infer sleep or waiting from inactivity.

By default, on startup, aggregate changes and every 15 seconds the plugin sends only `machine`, `state` and `active` to `report_activity`, plus normal MCP client metadata during initialization. This reveals work timing and concurrency. No session IDs, names, transcripts, paths, prompts, tool arguments or failure details are included. Network requests time out after 10 seconds and are cancelled when the facet unloads.

Set `PIINTOSH_SESSION_NAMES=1` in the Pi Roam server environment and restart to share working and recently failed session names. The activity line shows one name (up to 100 characters), rotating every 15 seconds when multiple sessions work. During a failure alert, the name identifies the failed session. Waiting and idle reports clear it. Names from any watched workspace may reveal sensitive information to everyone with hub access. Offline machines hide the label on screen, but the last report remains readable via `/events` until replaced or the hub restarts. Leave this option unset for counts only.

Run `pnpm --filter @piintosh/pi-roam-plugin test` for offline tests. The local declarations describe the subset of virtual Pi API imports used here; they do not replace a smoke test in a disposable Pi Roam installation.
