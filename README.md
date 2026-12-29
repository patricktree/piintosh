# Piintosh

A little monochrome Macintosh for the Wokyis on your desk. Piintosh watches work on multiple Pi Roam servers. It is an independent web app, not a remote control. It never needs a model call to animate.

![Piintosh showing three sessions on the 1280 × 720 display](qa/e2e/snapshots/display.spec.ts/compact--docker.png)

## Automatic desk

Open `/` on the display. No controls, cursor or scrolling are needed. The layout follows the work:

- The screen looks like a Macintosh of 1984. The menu bar lists every known Pi Roam instance, dithered while it is offline, and the time. Session titles are window titles, with activity, subagents and time in the row below. Failures and requests for input are alert boxes.
- When connected machines are idle, a sleeping Macintosh shows the time, with the instances as desktop icons. A lost feed or expired publishers show Offline instead.
- One session fills the screen. Up to three busy helpers sit under their parent, four to eight in two rows, and nine or more become a count. An envelope briefly marks an observed return; a failed helper gets an alert. Disappearance alone means neither.
- Two sessions sit side by side. Three or four use compact rows. More sessions rotate through balanced pages every ten seconds. The scroll bar shows which one is on screen. Busy helpers stay visible and animated in every layout: below their session in two windows, and in a tray at the end of its row in a list. If there are more than fit, `+N` counts the rest.

Sessions inside a Pi Roam project show the session in bold with the project in parentheses, for example **Avatar Improvements** (Piintosh). Outside a project, only the session name appears. If the line gets too long, the session is shortened and the project stays.

Work is audible. Each session or helper that is typing or editing types on its own keyboard. During tool calls its engine purrs softly while the wrench clunks and clicks. Everyone has their own rhythm, pitch and stereo position, including those on other pages, so more work sounds busier (up to 24 at once). Other poses are silent. Browsers block sound until someone clicks the page; start the kiosk with `--autoplay-policy=no-user-gesture-required` to hear it without interaction. Mute with the system volume. The keyboard and wrench recordings come from Josh Comeau's [Button Sounds](https://buttons.joshwcomeau.com) (MIT) and are served by the hub, not a CDN.

The bitmap fonts are adapted from [ChiKareGo2](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3780) and [FindersKeepers](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3809) by Giles Booth (Creative Commons Attribution). They are pixel sharp at 1280 × 720 and other multiples of 360 lines.

The name of the reporting Pi Roam instance stands below the avatar. From three sessions on, sessions of the same instance share one label along the left edge instead.

A machine label containing `MacBook` uses a laptop avatar, including for its helpers. Other machines keep the upright Macintosh. Thinking eyes follow three dots. For tool calls, the avatar squeezes its eyes shut and works up a sweat tightening a bolt on a running engine with pumping pistons and a smoking exhaust. While editing, it types next to a small document window where a line is deleted and retyped. Look for a sheet of paper, magnifier, checklist or a stack of papers being packed away for other activities. A raised hand means the publisher reported a request for input. A brief bounce marks an observed final answer, not proof of success. Reduced motion keeps the props but stops the animations.

![A session with three active subagents](qa/e2e/snapshots/display.spec.ts/team--docker.png)

## Run locally

Use Node 24.22.3 or newer on the 24 line, pnpm 12.21.0, Git and Docker. From a new checkout:

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm dev
```

Open the Vite address (normally <http://localhost:5173>). For the previous interactive display, use `/?classic`. Its **Piintosh** menu includes development-only expressions; choose **Live feed** to resume. **Machines** pins a machine or cycles online machines every 12 seconds. **View** zooms or enters fullscreen. Click the face to say hello. Generic work keeps the typing pose.

The local hub listens on `127.0.0.1:1984`. For a live demo without Pi Roam, run this in another terminal. Change the state to `idle` to finish, or leave it alone for 45 seconds to see offline mode.

```sh
curl -sS http://127.0.0.1:1984/mcp \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"report_activity","arguments":{"machine":"MacBook","state":"working","active":1,"activity":"Building Piintosh"}}}'
```

## Publish real activity

Build with `pnpm build`. Follow the [plugin instructions](apps/pi-roam-plugin/README.md) on each Pi Roam server. Set `PIINTOSH_MACHINE` in the server's environment, not the agent shell. For a local-only test use `PIINTOSH_MCP_URL=http://127.0.0.1:1984/mcp`. A Pi running via Finder does not automatically inherit terminal environment variables.

Other publishers can use the same MCP endpoint. [The contract](libs/activity-contracts/src/index.ts) lists all fields. Upgrade the hub before the publisher. Older publishers still appear as one group per machine. The plugin always shares available project, working session and helper names, the session name for waiting or recent failure alerts, activity counts, temporary keys, time first observed working, broad phases and helper transitions. New failures show “Session failed” and “Check Pi Roam” for up to 60 seconds when no session is working. Historical failures do not keep the display in an error state. Long names stay on one line; hover to see the full reported label. Reported names (which may contain prompt text) and optional activity text are visible to every authorized tailnet client. Keep secrets out of labels.

## Validate and deploy

- `pnpm gate:review` — formatting, docs, typecheck, lint, build, Vitest and Knip.
- `pnpm gate:merge` — also tests the compiled hub in Chromium via Docker Playwright Server, including a visual baseline. For intentional changes run `pnpm build && pnpm --filter @piintosh/e2e test:e2e --update-snapshots` and inspect the diff.
- `pnpm gate:deploy` — also boots a read-only Docker container and checks the UI and health endpoints. `pnpm build && docker build -t piintosh .` creates a named image locally.
- GitHub Actions verifies pushes to main and PRs. Use only GitHub-owned actions pinned by full commit SHA. The runner installs pnpm from `packageManager` and publishes with Docker Buildx. Manually run **Publish** on main to push the image to GHCR. Download the `piintosh-activity` artifact for the plugin. This does not deploy anything.
- [Private deployment repository](https://github.com/patricktree/deployment.piintosh) — Compose, Tailscale Serve and credential instructions. Never expose the hub publicly. There is no app-level authentication. Limit port 443 to trusted nodes. Any client with access can read and overwrite any machine report.

See the [documentation index](docs/README.md) for the architecture and decisions.
