# Piintosh

A tiny 1984-style Macintosh for your desk that shows what your [Pi Roam](https://github.com/earendil-works/pi) agents are doing, live and with sound.

![Piintosh on a small Macintosh-shaped display, asleep because no agent is working](docs/images/piintosh-on-desk.jpg)

Every working session gets its own little Mac, and so does every busy subagent. They act out what the agents really do right now. The more is going on, the louder it gets. When a session is finished, it goes _ding_, like a microwave.

|                                                  | Avatar                              | The agent is              | Sound             |
| ------------------------------------------------ | ----------------------------------- | ------------------------- | ----------------- |
| ![Thinking avatar](docs/images/thinking.png)     | Eyes follow three dots              | thinking                  |                   |
| ![Editing avatar](docs/images/editing.png)       | Types next to a document window     | editing files             | keyboard          |
| ![Tools avatar](docs/images/tools.png)           | Sweats over an engine with a wrench | calling tools             | engine and wrench |
| ![Reading avatar](docs/images/reading.png)       | Reads a sheet of paper              | reading files             |                   |
| ![Searching avatar](docs/images/searching.png)   | Looks through a magnifier           | searching                 |                   |
| ![Testing avatar](docs/images/testing.png)       | Ticks off a checklist               | running a test tool       |                   |
| ![Compacting avatar](docs/images/compacting.png) | Packs away a stack of papers        | compacting its context    |                   |
| ![Working avatar](docs/images/working.png)       | Types on the keyboard               | busy, without more detail | keyboard          |
| ![Waiting avatar](docs/images/waiting.png)       | Raises a hand                       | waiting for you           |                   |

Click a picture to watch and listen:

| Calling tools                                                                                                                                                | Thinking                                                                                                                                      | Three sessions, three subagents                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [![Watch a session calling tools](docs/images/video-calling-tools.jpg)](https://cdn.jsdelivr.net/gh/patricktree/piintosh@main/docs/videos/calling-tools.mp4) | [![Watch a session thinking](docs/images/video-thinking.jpg)](https://cdn.jsdelivr.net/gh/patricktree/piintosh@main/docs/videos/thinking.mp4) | [![Watch several sessions and subagents at work](docs/images/video-sessions-and-subagents.jpg)](https://cdn.jsdelivr.net/gh/patricktree/piintosh@main/docs/videos/sessions-and-subagents.mp4) |

If nothing is going on, the Mac falls asleep and shows the time. Failed sessions appear as an alert box.

![Three sessions with five subagents on the 1280 × 720 display](qa/e2e/snapshots/display.spec.ts/compact--docker.png)

## Privacy first

> [!WARNING]
> The hub has no login. Everyone who can reach it can read all names and overwrite any report. Keep it on your own machine or in a private network such as a [Tailscale](https://tailscale.com) tailnet, never on the public internet.

The plugin sends the names of working sessions, their projects and subagents. **A session name can contain text from your first message.** It also sends what kind of work is going on and since when. It never sends prompts, answers, code, file paths, commands or error details. [Everything it shares, in detail](apps/pi-roam-plugin/README.md#scope-and-privacy).

## What you need

- One or more [Pi Roam](https://github.com/earendil-works/pi) servers
- A computer that is always on for the hub, with Docker, Git, Node 24.22.3 or newer on the 24 line and pnpm 12.21.0
- Any screen with a browser. The design is pixel sharp at 1280 × 720. The one in the photo is a small Macintosh-shaped display from Wokyis
- A private network with HTTPS if Pi Roam or the display runs on another machine

## Set it up

### 1. Start the hub

```sh
git clone --recurse-submodules https://github.com/patricktree/piintosh.git
cd piintosh
pnpm install --frozen-lockfile
pnpm build
docker build -t piintosh .
docker run -d --name piintosh --restart unless-stopped --read-only -p 127.0.0.1:1984:1984 piintosh
```

Open <http://127.0.0.1:1984>. It says "Welcome to Piintosh." until the first machine reports.

To reach the hub from other machines, put HTTPS in front of it. With Tailscale, `tailscale serve --bg 1984` makes it available inside your tailnet as `https://<machine>.<tailnet>.ts.net`.

### 2. Connect Pi Roam

Do this on every Pi Roam server you want to see:

1. Set two environment variables for the **Pi Roam server process**: `PIINTOSH_MACHINE`, the name to show, and `PIINTOSH_MCP_URL`, the address of your hub followed by `/mcp`. On the same machine that is `http://127.0.0.1:1984/mcp`. A Pi started from the Finder does not see variables from your terminal.
2. Restart Pi Roam, then add the folder `apps/pi-roam-plugin/dist` under **Plugins → Add plugin**.

A name containing `MacBook` gets the laptop avatar. The [plugin instructions](apps/pi-roam-plugin/README.md) have all details.

### 3. Set up the display

Open the hub's address in full screen. Browsers block sound until someone clicks the page. This starts Chrome on macOS as a kiosk with sound, in its own profile:

```sh
open -na 'Google Chrome' --args --user-data-dir="$HOME/.piintosh-display" --no-first-run --no-default-browser-check \
  --autoplay-policy=no-user-gesture-required --kiosk http://127.0.0.1:1984/
```

Use the system volume to make it quieter or to mute it.

## What the display shows

- **Menu bar:** all known Pi Roam instances, gray while they are offline, and the time.
- **One session** fills the screen, with its subagents below it.
- **Two sessions** get a window each, **three or four** share a list. More sessions take turns every ten seconds; the scroll bar shows where you are.
- **Titles** read "Session (Project)". If the line gets too long, the session is shortened.
- **Subagents** always stay visible. `+N` counts those that do not fit.
- **An envelope** means that a subagent finished its work. **A little bounce** means that a session gave its final answer, not that it was right.

No mouse or keyboard is needed. With reduced motion turned on in the system, the avatars hold still.

## Develop

```sh
git submodule update --init --recursive
pnpm install --frozen-lockfile
pnpm dev
```

Open the Vite address, normally <http://localhost:5173>. The hub listens on `127.0.0.1:1984`. To see something without Pi Roam, send a report yourself. Change the state to `idle` to finish, or leave it alone for 45 seconds to see offline mode.

```sh
curl -sS http://127.0.0.1:1984/mcp \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"report_activity","arguments":{"machine":"MacBook","state":"working","active":1,"activity":"Building Piintosh"}}}'
```

Any program can report through this MCP endpoint. [The contract](libs/activity-contracts/src/index.ts) lists all fields. When upgrading, update the hub first, then the plugins. `/?classic` opens the earlier interactive view with a menu of all expressions during development.

- `pnpm gate:review` checks formatting, docs, types, lint, build, unit tests and unused code.
- `pnpm gate:merge` also tests the display in Chromium with Docker and compares screenshots. For intentional changes run `pnpm build && pnpm --filter @piintosh/e2e test:e2e --update-snapshots` and inspect the diff.
- `pnpm gate:deploy` also starts the read-only Docker image and checks it.

GitHub Actions runs these checks for `main` and pull requests, with GitHub-owned actions pinned by commit only. The manual **Publish** workflow pushes the image to GHCR and deploys nothing. See the [documentation index](docs/README.md) for the architecture and decisions.

## Credits and license

[MIT](LICENSE) © Patrick Kerschbaum. Included third-party work keeps its own license:

- Keyboard and wrench recordings from [Button Sounds](https://buttons.joshwcomeau.com) by Josh Comeau, [MIT](apps/web-app/public/button-sounds-LICENSE.txt)
- Bitmap fonts adapted from [ChiKareGo2](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3780) and [FindersKeepers](https://www.pentacom.jp/pentacom/bitfontmaker2/gallery/?id=3809) by Giles Booth, [Creative Commons Attribution](apps/web-app/public/fonts-LICENSE.txt)

Piintosh is a personal project. It is not affiliated with Apple or Earendil.
