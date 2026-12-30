# opencode-tps

[![License: WTFPL](https://img.shields.io/badge/license-WTFPL-brightgreen.svg)](LICENSE)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-plugin-8b7cf6.svg)](https://opencode.ai/docs/)
[![OpenCode CLI](https://img.shields.io/badge/OpenCode%20CLI-plugin-8b7cf6.svg)](https://opencode.ai/docs/cli/)
[![Tests](https://img.shields.io/badge/tests-35%20passed-success.svg)](#development)
[![CI](https://github.com/babico/opencode-tps/actions/workflows/ci.yml/badge.svg)](https://github.com/babico/opencode-tps/actions/workflows/ci.yml)

**English** · [Türkçe](README.tr.md)

OpenCode plugin for the **terminal UI** and **OpenCode Desktop** that shows **live TPS** (tokens per second), **session AVG**, and **average TTFT** (time to first token).

The Desktop part renders beside the composer: a custom Rune surface with the prompt's height and 10px radius in vertical mode, and OpenCode's native composer pill in horizontal mode.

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

- **One compact pill**: vertical mode stacks `TPS`, `AVG`, `TTFT` rows inside a single surface; labels are left-aligned and values right-aligned.
- In the vertical pill, the **TPS value is colored green** while streaming; idle values stay in the normal text color.
- **Vertical** mode sits **8px outside the centered composer column** (left or right by setting), aligned with the composer's top and bottom edges. Its height matches the Rune 2.6.4 prompt height (**89px**), with a matching **10px** radius; its height stays fixed when the composer expands.
- **Horizontal** mode is OpenCode's native composer pill in the lane above the input, next to the shell/subagent activity pills — the original placement. Its label uses fixed one-decimal values to keep width changes minimal while live values update.
- When there is not enough room beside the composer (narrow window, side panel open, or a window narrower than **976px**), the overlay **automatically switches to the horizontal composer-lane pill** above the input; it returns to vertical when there is room again.
- `Side` controls the vertical overlay's edge; the horizontal composer pill follows OpenCode's background-activity alignment.
- **Click to collapse** to a compact TPS pill; click again to expand.
- Vertical styling: Rune `ui.box` with the prompt's surface fill, subtle dark `bg-base` hairline border, raised elevation, 10px radius, 13px tabular values, hover/press states and keyboard focusability; collapsed height is 32px. Horizontal uses the host's native 32px composer pill.
- Preferences persist in the Desktop plugin global store (`plugin.opencode-tps.prefs`).
- Visible only while a chat screen is open (hidden in Settings and other screens); stays visible with `-` placeholders when no metrics are available yet.
- Aligns to Rune 2.6.4's centered 720pt composer column via the `composer.before` slot and reacts to window resizes; switches to the composer-lane pill when the vertical overlay has no room.

#### TUI footer

- The terminal UI shows `TPS … | AVG … | TTFT …` at the prompt footer while streaming.

![TUI demo](https://raw.githubusercontent.com/babico/opencode-tps/main/assets/demo.gif)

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

The package ships `dist/tui.js` and the `gui/` plugin folder (`plugin.toml` + CommonJS source, loaded directly by Desktop); no build step is needed to use it.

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

- OpenCode Desktop 2.6.4+ (GUI contract 1.22; tested with Rune 2.6.4 and 2.7.0)
- OpenCode CLI 2.4.6+ for the TUI part
- Bun 1.3+ and Node 20.19+ for development

### Usage

1. Send a prompt and watch the pill beside the composer while tokens stream.
2. Open **Settings → TPS** to show/hide the overlay and choose **Vertical/Horizontal** and **Left/Right**.
3. Click the pill to collapse or expand it.
4. Run **Toggle TPS overlay** from the command palette (assign a shortcut in Settings → Shortcuts if you want one).

### How it works

- The GUI plugin subscribes to OpenCode V2 server events: `session.execution.started`, `session.step.started`, `session.text.delta`, `session.reasoning.delta`, `session.tool.input.started`, `session.tool.input.delta`, `session.tool.called`, `session.step.ended`, `session.step.failed`, `session.execution.succeeded|failed|interrupted`, and `session.deleted`. Local windows listen to every connected server; remote Rune 2.7.0 windows subscribe only to their active server.
- Completed steps use the reported `output + reasoning` tokens; if usage is missing, the tracker falls back to byte-estimated text/reasoning/tool-input tokens. TTFT is recorded even for tool-only steps without reported tokens. Live TPS uses streamed text/reasoning deltas with UTF-8 byte estimation.
- The tracker is keyed by `${serverID}\n${sessionID}` and stores samples, request starts, per-message timings, session averages, and the last completed step.
- Render updates are throttled to 200 ms; a 500 ms tick prunes the 5-second window only while samples exist.
- The vertical overlay is rendered in Rune 2.6.4's `composer.before` slot, 8px beside the centered 720pt composer column (left or right by setting), aligned with the composer's 89px height and 10px radius. It is automatically hidden on Settings and other non-chat screens without timers or polling, and stays visible without flicker. It falls back to the native composer pill when the window is narrow, the side region is open, or the window is narrower than 976px.
- The GUI part is a `plugin.toml` folder (`gui/init.js`, `gui/events.js`, `gui/layout.js`, `gui/tracker.js`, `gui/format.js`, `gui/locales/`, `gui/icons/`) loaded directly by Desktop; the app provides `@opencode/plugin` and `@opencode/ui` at runtime.

### Development

```sh
npm install
npm run build          # TUI (dist/tui.js) + GUI syntax check
npm run typecheck
npm run typecheck:gui  # checkJs against @opencode/plugin/gui-experimental
npm run test:gui       # tracker, format, layout and event subscription unit tests
npm test               # all 35 tests (GUI, TUI and runtime packaging)
```

- `bun scripts/build.ts` builds `dist/tui.js`.
- `npm run build:gui` syntax-checks the GUI folder (`gui/init.js`, `gui/events.js`, `gui/layout.js`, `gui/tracker.js`, `gui/format.js`); Desktop loads the source directly, nothing to compile.
- `npm run typecheck:gui` type-checks the GUI JavaScript sources (`checkJs: true`) against `@opencode/plugin/gui-experimental`.
- `npm pack --dry-run` verifies the published tarball.

#### Project structure

```text
index.ts              server plugin entry (id: opencode-tps)
tui.tsx               TUI part (terminal prompt footer)
dist/tui.js           prebuilt TUI bundle
gui/plugin.toml       Desktop GUI manifest (contract 1.22)
gui/init.js           GUI window half: overlay, composer pill, settings, command
gui/events.js         local/remote-safe session event subscription helper
gui/layout.js         pure vertical/pill placement helpers and geometry constants
gui/tracker.js        pure TPS/AVG/TTFT tracker
gui/format.js         formatting helpers
gui/globals.d.ts      TextEncoder declaration for checkJs
gui/locales/          GUI translations (en, tr)
gui/icons/            GUI icons
test/                 TUI and runtime packaging tests
gui/test/             tracker, formatter, layout and event subscription tests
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
