# Piintosh

A little monochrome Macintosh for the Wokyis on your desk. Piintosh watches work on multiple Pi Roam servers. It is an independent web app, not a remote control. It never needs a model call to animate.

![Piintosh Classic on the 1280 × 720 display](qa/e2e/snapshots/display.spec.ts/working--docker.png)

## Run locally

Use Node 24.22.3 or newer on the 24 line, pnpm 12.21.0, Git and Docker. From a new checkout:

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm dev
```

Open the Vite address (normally <http://localhost:5173>). The **Piintosh** menu includes development-only expressions; choose **Live feed** to resume. **Machines** pins a machine or cycles online machines every 12 seconds. **View** zooms or enters fullscreen. Click the face to say hello. While working, the Macintosh types on a tiny keyboard. Reduced motion keeps the same pose without animation.

The local hub listens on `127.0.0.1:1984`. For a live demo without Pi Roam, run this in another terminal. Change the state to `idle` to finish, or leave it alone for 45 seconds to see offline mode.

```sh
curl -sS http://127.0.0.1:1984/mcp \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"report_activity","arguments":{"machine":"MacBook","state":"working","active":1,"activity":"Building Piintosh"}}}'
```

## Publish real activity

Build with `pnpm build`. Follow the [plugin instructions](apps/pi-roam-plugin/README.md) on each Pi Roam server. Set `PIINTOSH_MACHINE` in the server's environment, not the agent shell. For a local-only test use `PIINTOSH_MCP_URL=http://127.0.0.1:1984/mcp`. A Pi running via Finder does not automatically inherit terminal environment variables.

Other publishers can use the same MCP endpoint. [The contract](libs/activity-contracts/src/index.ts) lists all fields. By default the plugin sends only a machine label, aggregate state and count. Set `PIINTOSH_SESSION_NAMES=1` on a publisher to show the working or recently failed session name under the face. New failures show “Session failed” and “Check Pi Roam” for up to 60 seconds when no session is working. Historical failures do not keep the display in an error state. Long names stay on one line; hover to see the full reported label. Truncation is visual only: names (which may contain prompt text) and optional activity text are visible to every authorized tailnet client. Never put secrets in it.

## Validate and deploy

- `pnpm gate:review` — formatting, docs, typecheck, lint, build, Vitest and Knip.
- `pnpm gate:merge` — also tests the compiled hub in Chromium via Docker Playwright Server, including a visual baseline. For intentional changes run `pnpm build && pnpm --filter @piintosh/e2e test:e2e --update-snapshots` and inspect the diff.
- `pnpm gate:deploy` — also boots a read-only Docker container and checks the UI and health endpoints. `pnpm build && docker build -t piintosh .` creates a named image locally.
- GitHub Actions verifies pushes to main and PRs. Use only GitHub-owned actions pinned by full commit SHA. The runner installs pnpm from `packageManager` and publishes with Docker Buildx. Manually run **Publish** on main to push the image to GHCR. Download the `piintosh-activity` artifact for the plugin. This does not deploy anything.
- [Private deployment repository](https://github.com/patricktree/deployment.piintosh) — Compose, Tailscale Serve and credential instructions. Never expose the hub publicly. There is no app-level authentication. Limit port 443 to trusted nodes. Any client with access can read and overwrite any machine report.

See the [documentation index](docs/README.md) for the architecture and decisions.
