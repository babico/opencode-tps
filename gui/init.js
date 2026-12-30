const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const { createTracker } = require("./tracker")
const { formatPill, formatPillFixed, formatRate, formatRateFixed, formatTtft } = require("./format")
const {
  OVERLAY_WIDTH,
  OVERLAY_HEIGHT,
  computeVerticalPlacement,
  computeOverlayPin,
  shouldShowComposerPill,
} = require("./layout")

/**
 * @typedef {{
 *   enabled: boolean,
 *   layout: "vertical" | "horizontal",
 *   side: "left" | "right",
 *   collapsed: boolean,
 * }} Prefs
 * @typedef {{ liveTps?: number, avgTps?: number, avgTtftMs?: number }} Snapshot
 * @typedef {{ side: "left" | "right", edge: number }} Placement
 */

module.exports = plugin.defineWindow((ctx) => {
  const { Server, Sessions, Store, I18n, Layout, System, App } = ctx.services
  const prefs = Store.Value("prefs", /** @type {Prefs} */ ({
    enabled: true,
    layout: "vertical",
    side: "right",
    collapsed: false,
  }))
  const changed = ctx.CreateSignal()
  const tracker = createTracker()
  let disposed = false
  let scheduled = false
  /** @type {number | null} */
  let viewportWidth = null

  ctx.Disposing.Connect(() => {
    disposed = true
  })

  /**
   * @returns {Prefs}
   */
  function getPrefs() {
    const value = prefs.Get()
    return {
      enabled: value.enabled !== false,
      layout: value.layout === "horizontal" ? "horizontal" : "vertical",
      side: value.side === "left" ? "left" : "right",
      collapsed: value.collapsed === true,
    }
  }

  /**
   * @param {Partial<Prefs>} patch
   */
  function setPrefs(patch) {
    prefs.Set({ ...getPrefs(), ...patch })
  }

  function toggleCollapsed() {
    setPrefs({ collapsed: !getPrefs().collapsed })
  }

  function schedule() {
    if (disposed || scheduled) return
    scheduled = true
    task.delay(0.2, () => {
      scheduled = false
      if (!disposed) changed.Fire()
    })
  }

  let uiState = ""
  function tick() {
    if (disposed) return
    let dirty = tracker.prune(System.Now())
    const nextUiState = `${Layout.Narrow()}:${Layout.RegionOpen()}:${viewportWidth ?? ""}`
    if (nextUiState !== uiState) {
      uiState = nextUiState
      dirty = true
    }
    if (dirty) changed.Fire()
    task.delay(0.5, tick)
  }
  task.delay(0.5, tick)

  prefs.Changed.Connect(() => changed.Fire())
  I18n.Changed.Connect(() => changed.Fire())
  App.RouteChanged.Connect(() => changed.Fire())

  function chatActive() {
    return App.Route().kind === "session"
  }

  /**
   * @param {any} event
   */
  function onEvent(event) {
    const data = event.data || {}
    const sessionID = data.sessionID
    if (!sessionID) return
    const key = `${event.serverId}\n${sessionID}`
    const at = System.Now()
    switch (event.type) {
      case "session.execution.started":
        tracker.executionStarted(key, at)
        break
      case "session.step.started":
        tracker.stepStarted(key, data.assistantMessageID, at)
        break
      case "session.text.delta":
      case "session.reasoning.delta":
        tracker.delta(key, data.assistantMessageID, typeof data.delta === "string" ? data.delta : "", at)
        break
      case "session.tool.input.started":
        tracker.toolInputStarted(key, data.assistantMessageID, at)
        break
      case "session.tool.input.delta":
        tracker.toolInputDelta(key, data.assistantMessageID, typeof data.delta === "string" ? data.delta : "", at)
        break
      case "session.tool.called":
        tracker.toolCalled(key, data.assistantMessageID, at)
        break
      case "session.step.ended":
        tracker.stepEnded(key, data.assistantMessageID, at, data.tokens || { output: 0, reasoning: 0 }, data.finish || "")
        break
      case "session.step.failed":
        tracker.stepFailed(key, data.assistantMessageID)
        break
      case "session.execution.succeeded":
      case "session.execution.failed":
      case "session.execution.interrupted":
        tracker.executionEnded(key)
        break
      case "session.deleted":
        tracker.forget(key)
        break
      default:
        return
    }
    schedule()
  }

  // Omit the server option so it follows the window's active server.
  // A remote GUI plugin may not subscribe to events from another server, so
  // `{ server: "*" }` throws when Rune Desktop is connected to a remote server.
  Server.OnEvent("session.").Connect(onEvent)
  Sessions.Changed.Connect(() => schedule())

  /**
   * @param {string | undefined} sessionId
   * @param {string | undefined} [server]
   * @returns {Snapshot}
   */
  function snapshotForId(sessionId, server) {
    const session = sessionId ? (server ? Sessions.Get(sessionId, server) : Sessions.Get(sessionId)) : null
    if (!session) return {}
    return tracker.snapshot(
      `${session.serverId}\n${session.id}`,
      System.Now(),
      session.busy === true,
    )
  }

  /**
   * @param {string | undefined} sessionId
   * @returns {Placement | null}
   */
  function verticalPlacement(sessionId) {
    const current = getPrefs()
    return computeVerticalPlacement({
      enabled: current.enabled,
      layout: current.layout,
      side: current.side,
      viewportWidth,
      chatActive: chatActive(),
      narrow: Layout.Narrow(),
      regionOpen: Layout.RegionOpen(sessionId),
    })
  }

  /**
   * @param {Snapshot} snapshot
   * @param {Prefs} current
   * @returns {string}
   */
  function ariaLabel(snapshot, current) {
    return `${I18n.T("aria")}: ${formatPill(snapshot)}. ${current.collapsed ? I18n.T("expand") : I18n.T("collapse")}`
  }

  /**
   * @param {string} label
   * @param {string} value
   * @param {boolean} live
   */
  function metricRow(label, value, live) {
    return ui.row({ justify: "between", w: "full" }, [
      ui.text(label, { size: 13 }),
      ui.text(value, { size: 13, tabular: true, color: live ? "status-success" : "text-base" }),
    ])
  }

  ctx.AddSlot({
    id: "viewport",
    at: "window.bottom",
    order: 0,
    render: (_view, props) => {
      if (typeof props.width !== "number" || !Number.isFinite(props.width) || props.width <= 0) return null
      if (viewportWidth !== props.width) {
        viewportWidth = props.width
        if (!disposed) task.defer(() => { if (!disposed) changed.Fire() })
      }
      return null
    },
  })

  ctx.AddSlot({
    id: "tps-vertical",
    at: "composer.before",
    order: 10,
    render: (view, props) => {
      const sessionId = props.sessionId
      const server = props.server
      const placement = verticalPlacement(sessionId)
      const layoutState = placement
        ? `${placement.side}:${placement.edge}:${viewportWidth}`
        : `hidden:${chatActive()}:${viewportWidth ?? ""}:${Layout.Narrow()}:${sessionId ? Layout.RegionOpen(sessionId) : ""}`
      const version = `${sessionId ?? ""}:${server ?? ""}:${props.draft ? 1 : 0}:${layoutState}:${changed.Version()}:${prefs.Version()}:${I18n.Locale().id}`
      return view.Memo("tps-vertical", version, () => {
        if (!placement) return null
        const snapshot = snapshotForId(sessionId, server)
        const current = getPrefs()
        const live = snapshot.liveTps !== undefined
        const rows = [metricRow("TPS", formatRate(snapshot.liveTps) ?? "-", live)]
        if (!current.collapsed) {
          rows.push(metricRow("AVG", formatRate(snapshot.avgTps) ?? "-", false))
          rows.push(metricRow("TTFT", formatTtft(snapshot.avgTtftMs) ?? "-", false))
        }
        return ui.box(
          {
            w: OVERLAY_WIDTH,
            h: current.collapsed ? 32 : OVERLAY_HEIGHT,
            fill: "surface-1",
            hover: "surface-hover",
            press: "surface-press",
            border: "bg-base",
            borderWidth: 0.5,
            radius: 10,
            shadow: "raised",
            cursor: "pointer",
            pin: computeOverlayPin(placement.side),
            focusable: true,
            role: "button",
            label: ariaLabel(snapshot, current),
            onPress: view.Handler(toggleCollapsed),
          },
          [
            ui.col(
              {
                w: "full",
                h: "full",
                justify: current.collapsed ? "center" : "between",
                align: "stretch",
                gap: 4,
                px: 10,
                py: current.collapsed ? 6 : 8,
              },
              rows,
            ),
          ],
        )
      })
    },
  })

  ctx.AddComposerPill({
    id: "tps",
    order: 10,
    show(props) {
      const current = getPrefs()
      const placement = verticalPlacement(props.sessionId)
      if (
        !shouldShowComposerPill({
          enabled: current.enabled,
          layout: current.layout,
          chatActive: chatActive(),
          viewportWidth,
          placement,
        })
      ) {
        return undefined
      }
      const snapshot = snapshotForId(props.sessionId)
      return {
        label: current.collapsed ? `TPS ${formatRateFixed(snapshot.liveTps)}` : formatPillFixed(snapshot),
        title: ariaLabel(snapshot, current),
      }
    },
    run() {
      toggleCollapsed()
    },
  })

  ctx.AddSettingsPage({
    id: "opencode-tps",
    title: I18n.T("title"),
    description: I18n.T("description"),
    icon: "gauge",
    entries: [
      { id: "enabled", title: I18n.T("enabled"), description: I18n.T("enabled.description") },
      { id: "layout", title: I18n.T("layout"), description: I18n.T("layout.description") },
      { id: "side", title: I18n.T("side"), description: I18n.T("side.description") },
    ],
    render: (view) =>
      view.Memo("tps-settings", `${prefs.Version()}:${I18n.Locale().id}`, () => {
        const current = getPrefs()
        return ui.col({ gap: 16 }, [
          ui.settingsList({ title: I18n.T("section") }, [
            ui.settingsRow(
              { id: "enabled", title: I18n.T("enabled"), description: I18n.T("enabled.description") },
              ui.switch({
                label: I18n.T("enabled"),
                checked: current.enabled,
                onChange: view.Handler((event) => setPrefs({ enabled: event.checked === true })),
              }),
            ),
            ui.settingsRow(
              { id: "layout", title: I18n.T("layout"), description: I18n.T("layout.description") },
              ui.select({
                label: I18n.T("layout"),
                value: current.layout,
                options: [
                  { value: "vertical", label: I18n.T("layout.vertical") },
                  { value: "horizontal", label: I18n.T("layout.horizontal") },
                ],
                onChange: view.Handler((event) =>
                  setPrefs({ layout: event.value === "horizontal" ? "horizontal" : "vertical" }),
                ),
              }),
            ),
            ui.settingsRow(
              { id: "side", title: I18n.T("side"), description: I18n.T("side.description") },
              ui.select({
                label: I18n.T("side"),
                value: current.side,
                options: [
                  { value: "left", label: I18n.T("side.left") },
                  { value: "right", label: I18n.T("side.right") },
                ],
                onChange: view.Handler((event) =>
                  setPrefs({ side: event.value === "left" ? "left" : "right" }),
                ),
              }),
            ),
          ]),
        ])
      }),
  })

  ctx.AddCommand({
    id: "toggle",
    title: I18n.T("command.toggle"),
    run: () => setPrefs({ enabled: !getPrefs().enabled }),
  })
})
