const plugin = require("@opencode/plugin")
const ui = require("@opencode/ui")
const { createTracker } = require("./tracker")
const { formatPill, formatPillFixed, formatRate, formatRateFixed, formatTtft } = require("./format")
const {
  OVERLAY_WIDTH,
  OVERLAY_BOTTOM,
  computeVerticalPlacement,
  shouldShowComposerPill,
} = require("./layout")

/**
 * @typedef {{
 *   enabled: boolean,
 *   layout: "vertical" | "horizontal",
 *   side: "left" | "right",
 *   collapsed: boolean,
 * }} Prefs
 */

module.exports = plugin.defineWindow((ctx) => {
  const { Server, Sessions, Store, I18n, Layout, System } = ctx.services
  const prefs = Store.Value("prefs", /** @type {Prefs} */ ({
    enabled: true,
    layout: "vertical",
    side: "right",
    collapsed: false,
  }))
  const changed = ctx.CreateSignal()
  const ping = ctx.CreateSignal()
  const tracker = createTracker()
  let disposed = false
  let scheduled = false
  let viewportWidth = null
  let headerVisible = false
  let headerRenderAt = 0

  const HEARTBEAT_MS = 0.1
  const HIDDEN_HEARTBEAT_MS = 0.5
  const HEADER_STALE_MS = 280

  ctx.Disposing.Connect(() => {
    disposed = true
  })

  function getPrefs() {
    const value = prefs.Get()
    return {
      enabled: value.enabled !== false,
      layout: value.layout === "horizontal" ? "horizontal" : "vertical",
      side: value.side === "left" ? "left" : "right",
      collapsed: value.collapsed === true,
    }
  }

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
    const nextUiState = `${headerVisible}:${Layout.Narrow()}:${Layout.RegionOpen()}:${viewportWidth ?? ""}`
    if (nextUiState !== uiState) {
      uiState = nextUiState
      dirty = true
    }
    if (dirty) changed.Fire()
    task.delay(0.5, tick)
  }
  task.delay(0.5, tick)

  let heartbeatHidden = true
  function heartbeat() {
    if (disposed) return
    if (!headerVisible) {
      heartbeatHidden = true
      ping.Fire()
      task.delay(HIDDEN_HEARTBEAT_MS, heartbeat)
      return
    }
    if (heartbeatHidden) {
      heartbeatHidden = false
      ping.Fire()
      task.delay(HEARTBEAT_MS, heartbeat)
      return
    }
    if (System.Now() - headerRenderAt > HEADER_STALE_MS) {
      headerVisible = false
      changed.Fire()
      task.delay(HIDDEN_HEARTBEAT_MS, heartbeat)
      return
    }
    const current = getPrefs()
    if (current.enabled && current.layout === "vertical") ping.Fire()
    task.delay(HEARTBEAT_MS, heartbeat)
  }
  task.delay(HEARTBEAT_MS, heartbeat)

  prefs.Changed.Connect(() => {
    if (getPrefs().enabled) ping.Fire()
    changed.Fire()
  })
  I18n.Changed.Connect(() => changed.Fire())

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

  Server.OnEvent("session.", { server: "*" }).Connect(onEvent)
  Sessions.Changed.Connect(() => schedule())

  function snapshotForId(sessionId, server) {
    const session = sessionId ? (server ? Sessions.Get(sessionId, server) : Sessions.Get(sessionId)) : null
    if (!session) return {}
    return tracker.snapshot(
      `${session.serverId}\n${session.id}`,
      System.Now(),
      session.busy === true,
    )
  }

  function verticalPlacement(sessionId) {
    const current = getPrefs()
    return computeVerticalPlacement({
      enabled: current.enabled,
      layout: current.layout,
      side: current.side,
      viewportWidth,
      headerVisible,
      narrow: Layout.Narrow(),
      regionOpen: Layout.RegionOpen(sessionId),
    })
  }

  function ariaLabel(snapshot, current) {
    return `${I18n.T("aria")}: ${formatPill(snapshot)}. ${current.collapsed ? I18n.T("expand") : I18n.T("collapse")}`
  }

  function metricRow(label, value, live) {
    return ui.row({ justify: "between", w: "full" }, [
      ui.text(label, { size: 13 }),
      ui.text(value, { size: 13, tabular: true, color: live ? "status-success" : "text-base" }),
    ])
  }

  ctx.AddSlot({
    id: "chat-presence",
    at: "session.header",
    order: 0,
    render: (view, props) => {
      const next = props.active !== false
      return view.Memo("chat-presence", `${next ? 1 : 0}:${ping.Version()}`, () => {
        headerRenderAt = System.Now()
        if (next !== headerVisible) {
          headerVisible = next
          if (!disposed) task.defer(() => { if (!disposed) changed.Fire() })
        }
        return ui.text(String(ping.Version()), { size: 1, opacity: 0.01, pin: { left: 0, top: 0 } })
      })
    },
  })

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
    at: "window.overlay",
    order: 10,
    render: (view, props) => {
      const sessionId = props.sessionId
      const server = props.server
      const placement = verticalPlacement(sessionId)
      const layoutState = placement
        ? `${placement.side}:${placement.edge}:${viewportWidth}`
        : `hidden:${headerVisible}:${viewportWidth ?? ""}:${Layout.Narrow()}:${sessionId ? Layout.RegionOpen(sessionId) : ""}`
      const version = `${sessionId ?? ""}:${server ?? ""}:${layoutState}:${changed.Version()}:${prefs.Version()}:${I18n.Locale().id}`
      return view.Memo("tps-vertical", version, () => {
        if (!sessionId || !placement) return null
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
            h: current.collapsed ? 32 : 89,
            fill: "surface-1",
            hover: "surface-hover",
            press: "surface-press",
            border: "border-weak",
            radius: 10,
            shadow: "raised",
            cursor: "pointer",
            pin: placement.side === "right" ? { right: placement.edge, bottom: OVERLAY_BOTTOM } : { left: placement.edge, bottom: OVERLAY_BOTTOM },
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
          headerVisible,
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
