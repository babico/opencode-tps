# opencode-tps

[![License: WTFPL](https://img.shields.io/badge/license-WTFPL-brightgreen.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-plugin-8b7cf6.svg)](https://opencode.ai/docs/)
[![OpenCode CLI](https://img.shields.io/badge/OpenCode%20CLI-plugin-8b7cf6.svg)](https://opencode.ai/docs/cli/)
[![Tests](https://img.shields.io/badge/tests-22%20passed-success.svg)](#development)
[![CI](https://github.com/babico/opencode-tps/actions/workflows/ci.yml/badge.svg)](https://github.com/babico/opencode-tps/actions/workflows/ci.yml)

**English** · [Türkçe](README.tr.md)

OpenCode plugin for the **terminal UI** and **OpenCode Desktop** that shows **live TPS** (tokens per second), **session AVG**, and **average TTFT** (time to first token).

The Desktop part renders a native OpenCode pill beside the composer: no custom card, no icon — just OpenCode's own pill styling (background, elevation, 8px radius, 13px/440 type).

![TPS overlay beside the composer](assets/screenshot-overlay.png)

> Screenshots are captured from the real OpenCode Desktop window; personal details and provider/model names are blurred.

### Features

#### Live metrics

- **Live TPS** over a 5-second window with a 1.5-second stale cutoff, updated while tokens stream.
- **Session AVG** accumulated from completed steps (output + reasoning tokens over active streaming time).
- **Average TTFT** measured from each step's own request start to its first response.
- Tool-call steps end at the last tool call; failed or interrupted steps never enter the averages.
- Byte-based token estimation (`TextEncoder`) so UTF-8 text is counted correctly.

#### Desktop GUI overlay

- **One native pill**: vertical mode stacks `TPS`, `AVG`, `TTFT` rows inside a single pill; labels are left-aligned and values right-aligned.
- In the vertical pill, the **TPS value is colored green** while streaming; idle values stay in the normal text color.
- **Vertical** mode sits to the **left or right of the composer**, bottom-anchored to the composer's bottom. Its height matches the composer's **88px default height** and never grows or moves up when the composer expands.
- **Horizontal** mode is a fixed-width native-style pill in the composer lane above the input, next to the shell/subagent activity pills — the original placement. Fixed metric cells with tabular numbers keep its width steady while live values update.
- When there is not enough room beside the composer (for example, when the right side panel is open or the window is narrow), the overlay **automatically switches to the horizontal composer-lane pill** above the input; it returns to vertical when there is room again.
- `Side` controls the vertical overlay's edge; the horizontal composer pill follows OpenCode's background-activity alignment.
- **Click to collapse** to a compact TPS pill; click again to expand.
- Native OpenCode pill styling: 32px height (auto for the vertical pill), 8px radius, raised elevation, 13px/440 type, `-0.04px` letter spacing, dark-mode layer background, hover and focus states.
- Preferences persist in the Desktop plugin global store (`plugin.opencode-tps.prefs`).
- Follows the composer when the side panel or window resizes; switches to the composer-lane pill automatically when the vertical overlay has no room.

#### TUI footer

- The terminal UI shows `TPS … | AVG … | TTFT …` at the prompt footer while streaming.

![TUI demo](assets/demo.gif)

#### Settings and commands

- **Settings → TPS**: Show TPS overlay, Orientation (`Vertical` / `Horizontal`), Side (`Left` / `Right`).
- Command palette: **Toggle TPS overlay** (no default keybinding; assign one in Settings → Shortcuts).
- Clicking the pill toggles its collapsed state.

| Setting | Default | Values |
|---|---|---|
| `enabled` | `true` | Show/hide the overlay |
| `layout` | `vertical` | `vertical`, `horizontal` |
| `side` | `right` | `left`, `right` |
| `collapsed` | `false` | Toggled by clicking the pill |

### Installation

The package ships prebuilt `gui-experimental.cjs` and `dist/tui.js`; no build step is needed to use it.

#### 1. npm (recommended)

Install from the npm registry and register it in the global config with OpenCode's package-plugin CLI:

```sh
opencode plugin add @babico/opencode-tps
```

You can also install straight from GitHub using npm's Git package specifier:

```sh
opencode plugin add github:babico/opencode-tps
```

Or install the package manually with npm in the global OpenCode config directory:

```sh
cd ~/.config/opencode
npm install @babico/opencode-tps
```

Then add `"@babico/opencode-tps"` to the `plugins` array in `~/.config/opencode/opencode.json(c)`:

```jsonc
{
  "plugins": [
    "@babico/opencode-tps"
  ]
}
```

OpenCode Desktop reads GUI plugins from the global `opencode.json(c)`; the CLI/TUI part loads from the same plugin entry (the package includes a server part, the TUI part, and the GUI part).

#### 2. Copy into the global plugins folder

```sh
git clone https://github.com/babico/opencode-tps.git \
  ~/.config/opencode/plugins/opencode-tps
```

OpenCode Desktop scans the global plugins folder and loads the plugin automatically.

#### 3. Alternative: load from any directory

```sh
git clone https://github.com/babico/opencode-tps.git \
  ~/Projects/opencode-tps
```

Add the absolute path to the `plugins` array in `~/.config/opencode/opencode.json(c)`:

```jsonc
{
  "plugins": [
    "/home/USER/Projects/opencode-tps"
  ]
}
```

For a TUI-only local setup, the same path can also be listed in `~/.config/opencode/cli.json`.

Config changes are watched live by OpenCode; a restart is usually not required.

#### Requirements

- OpenCode Desktop 2.4.4+ (tested with 2.4.4)
- OpenCode CLI 2.4.6+ for the TUI part
- Bun 1.3+ and Node 20.19+ for development

### Usage

1. Send a prompt and watch the pill beside the composer while tokens stream.
2. Open **Settings → TPS** to show/hide the overlay and choose **Vertical/Horizontal** and **Left/Right**.
3. Click the pill to collapse or expand it.
4. Run **Toggle TPS overlay** from the command palette (assign a shortcut in Settings → Shortcuts if you want one).

### How it works

- The GUI plugin subscribes to OpenCode V2 server events: `session.execution.started`, `session.step.started`, `session.text.delta`, `session.reasoning.delta`, `session.tool.input.started`, `session.tool.called`, `session.step.ended`, `session.step.failed`, `session.execution.succeeded|failed|interrupted`, and `session.deleted`.
- Completed steps use the reported `output + reasoning` tokens; live TPS uses streamed text/reasoning deltas with UTF-8 byte estimation.
- The tracker is keyed by `${serverID}\n${sessionID}` and stores samples, request starts, per-message timings, session averages, and the last completed step.
- Render updates are throttled to 200 ms; a 500 ms tick prunes the 5-second window only while samples exist.
- The overlay is anchored to the composer element (`[data-component="composer"]`) and follows it with `ResizeObserver`.
- The GUI bundle is one CommonJS file built with `@opencode/plugin/gui/vite`; the app provides `@opencode/plugin/gui`, `solid-js`, `solid-js/web`, and `effect`.

### Development

```sh
npm install
npm --prefix gui install
npm run build          # TUI (dist/tui.js) + GUI (gui-experimental.cjs)
npm run typecheck
npm --prefix gui run typecheck
bun test gui/test/tracker.test.ts gui/test/format.test.ts
bun test --conditions=browser --preload @opentui/solid/preload test/plugin.test.tsx
```

- `bun scripts/build.ts` builds `dist/tui.js`.
- `npm --prefix gui run build` builds `gui-experimental.cjs`.
- `npm pack --dry-run` verifies the published tarball.

#### Project structure

```text
index.ts              server plugin entry (id: opencode-tps)
tui.tsx               TUI part (terminal prompt footer)
dist/tui.js           prebuilt TUI bundle
gui-experimental.cjs  prebuilt Desktop GUI bundle
gui/                  GUI build workspace (@opencode/plugin 2.4.4, Vite, Solid, Effect)
gui/src/gui.tsx       GUI plugin: event tracker, overlay, settings, command
gui/src/tracker.ts    pure TPS/AVG/TTFT tracker
gui/src/format.ts     formatting helpers
gui/src/rail.css      native OpenCode pill styles
gui/assets/           gauge icons
test/                 TUI tests
gui/test/             tracker and formatter tests
assets/               README screenshots and demo
```

#### Stored settings

| Store | Contents |
|---|---|
| `prefs` (`plugin.opencode-tps.prefs`) | `enabled` (`true`), `layout` (`vertical`), `side` (`right`), `collapsed` (`false`) |

### Credits

- Forked from [Tarquinen/oc-tps](https://github.com/Tarquinen/oc-tps) (TUI plugin).
- Desktop GUI part, native pill overlay, settings, tests, and packaging by [babico](https://github.com/babico).

### License

[WTFPL](LICENSE)
