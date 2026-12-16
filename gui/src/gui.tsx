import {
  Command,
  Plugin,
  SettingsPage,
  Slot,
  Store,
  Style,
  createKeyed,
} from "@opencode/plugin/gui"
import type { MountedSession, SessionScreen } from "@opencode/plugin/gui"
import { Schema } from "effect"
import { Show, createEffect, createMemo, createSignal, onCleanup, onMount } from "solid-js"
import { Portal } from "solid-js/web"
import gauge from "../assets/gauge.svg?raw"
import { formatPill, formatRate, formatTtft } from "./format"
import railCss from "./rail.css?inline"
import { createTracker } from "./tracker"

type HeaderInput = {
  readonly session: MountedSession
  readonly screen: SessionScreen
  readonly active: boolean
  readonly compact: boolean
}

type Position = {
  left: number
  top: number
  ready: boolean
  fit: boolean
}

const Prefs = Schema.Struct({
  enabled: Schema.Boolean,
  layout: Schema.Literals(["vertical", "horizontal"]),
  side: Schema.Literals(["left", "right"]),
  collapsed: Schema.Boolean,
})

export default Plugin.define({
  i18n: {
    en: {
      title: "TPS",
      description: "Live tokens per second, session average, and average time to first token in a floating overlay.",
      section: "Overlay",
      enabled: "Show TPS overlay",
      "enabled.description": "Show live TPS, session AVG, and average TTFT over the chat.",
      layout: "Orientation",
      "layout.description": "Vertical beside the input; horizontal in the composer lane above it.",
      "layout.vertical": "Vertical",
      "layout.horizontal": "Horizontal",
      side: "Side",
      "side.description": "Edge of the input the vertical overlay sits on.",
      "side.left": "Left",
      "side.right": "Right",
      collapse: "Collapse TPS",
      expand: "Expand TPS",
      aria: "TPS metrics",
      "command.toggle": "Toggle TPS overlay",
    },
    tr: {
      title: "TPS",
      description: "Canlı saniyedeki token, oturum ortalaması ve ortalama ilk token süresini yüzen bir katmanda gösterir.",
      section: "Katman",
      enabled: "TPS katmanını göster",
      "enabled.description": "Canlı TPS, oturum ortalaması ve ortalama TTFT'yi sohbetin üzerinde gösterir.",
      layout: "Yön",
      "layout.description": "Dikey giriş alanının yanında; yatay composer'ın üstündeki pill satırında.",
      "layout.vertical": "Dikey",
      "layout.horizontal": "Yatay",
      side: "Taraf",
      "side.description": "Dikey katmanın giriş alanının hangi tarafında duracağı.",
      "side.left": "Sol",
      "side.right": "Sağ",
      collapse: "TPS'yi daralt",
      expand: "TPS'yi genişlet",
      aria: "TPS metrikleri",
      "command.toggle": "TPS katmanını aç/kapat",
    },
  },
  stores: {
    prefs: Store.global(Prefs, {
      enabled: true,
      layout: "vertical",
      side: "right",
      collapsed: false,
    }),
  },
  icons: { gauge },
  setup(ctx) {
    const prefs = ctx.stores.prefs
    const tracker = createTracker()
    const [revision, setRevision] = createSignal(0)
    let scheduled: ReturnType<typeof setTimeout> | undefined

    const snapshotFor = (session: MountedSession) => {
      const running = session.server.data.session.status(session.id) === "running"
      return tracker.snapshot(session.key, Date.now(), running)
    }

    const bump = () => {
      scheduled = undefined
      setRevision((value) => value + 1)
    }
    const scheduleBump = () => {
      if (scheduled !== undefined) return
      scheduled = setTimeout(bump, 200)
    }

    const tick = setInterval(() => {
      if (tracker.prune(Date.now())) setRevision((value) => value + 1)
    }, 500)

    onCleanup(() => {
      if (scheduled !== undefined) clearTimeout(scheduled)
      clearInterval(tick)
    })

    createKeyed(
      () => ctx.servers.list(),
      (serverIDs) => {
        for (const serverID of serverIDs) {
          createKeyed(
            () => ctx.servers.get(serverID)?.data,
            (data) => {
              if (!data) return
              const keyOf = (sessionID: string) => `${serverID}\n${sessionID}`
              const subscriptions = [
                data.on("session.execution.started", (event) => {
                  tracker.executionStarted(keyOf(event.data.sessionID), event.created)
                  scheduleBump()
                }),
                data.on("session.step.started", (event) => {
                  tracker.stepStarted(keyOf(event.data.sessionID), event.data.assistantMessageID, event.created)
                  scheduleBump()
                }),
                data.on("session.text.delta", (event) => {
                  tracker.delta(keyOf(event.data.sessionID), event.data.assistantMessageID, event.data.delta, event.created)
                  scheduleBump()
                }),
                data.on("session.reasoning.delta", (event) => {
                  tracker.delta(keyOf(event.data.sessionID), event.data.assistantMessageID, event.data.delta, event.created)
                  scheduleBump()
                }),
                data.on("session.tool.input.started", (event) => {
                  tracker.toolInputStarted(keyOf(event.data.sessionID), event.data.assistantMessageID, event.created)
                  scheduleBump()
                }),
                data.on("session.tool.called", (event) => {
                  tracker.toolCalled(keyOf(event.data.sessionID), event.data.assistantMessageID, event.created)
                  scheduleBump()
                }),
                data.on("session.step.ended", (event) => {
                  tracker.stepEnded(
                    keyOf(event.data.sessionID),
                    event.data.assistantMessageID,
                    event.created,
                    event.data.tokens,
                    event.data.finish,
                  )
                  scheduleBump()
                }),
                data.on("session.step.failed", (event) => {
                  tracker.stepFailed(keyOf(event.data.sessionID), event.data.assistantMessageID)
                  scheduleBump()
                }),
                data.on("session.execution.succeeded", (event) => {
                  tracker.executionEnded(keyOf(event.data.sessionID))
                  scheduleBump()
                }),
                data.on("session.execution.failed", (event) => {
                  tracker.executionEnded(keyOf(event.data.sessionID))
                  scheduleBump()
                }),
                data.on("session.execution.interrupted", (event) => {
                  tracker.executionEnded(keyOf(event.data.sessionID))
                  scheduleBump()
                }),
                data.on("session.deleted", (event) => {
                  tracker.forget(keyOf(event.data.sessionID))
                  scheduleBump()
                }),
              ]
              onCleanup(() => {
                for (const unsubscribe of subscriptions) unsubscribe()
              })
            },
          )
        }
      },
      { equals: (previous, next) => previous.length === next.length && previous.every((id, i) => id === next[i]) },
    )

    const TpsOverlay = (props: { input: HeaderInput }) => {
      const snapshot = createMemo(() => {
        revision()
        return snapshotFor(props.input.session)
      })
      const visible = () => {
        const current = snapshot()
        return current.liveTps !== undefined || current.avgTps !== undefined
      }
      const live = () => snapshot().liveTps !== undefined
      const collapsed = () => prefs.value.collapsed
      const tpsValue = () => formatRate(snapshot().liveTps) ?? "-"
      const avgValue = () => formatRate(snapshot().avgTps) ?? "-"
      const ttftValue = () => formatTtft(snapshot().avgTtftMs) ?? "-"

      const [position, setPosition] = createSignal<Position>({ left: 0, top: 0, ready: false, fit: false })
      const [lane, setLane] = createSignal<HTMLElement | undefined>()

      const composer = () => {
        const chat = document.querySelector<HTMLElement>('[data-slot="session-chat-panel"]')
        return (
          chat?.querySelector<HTMLElement>('[data-component="composer"]') ??
          document.querySelector<HTMLElement>('[data-component="composer"]')
        )
      }

      let observer: ResizeObserver | undefined
      let observedComposer: HTMLElement | undefined

      const observe = () => {
        if (!observer) return
        const chat = document.querySelector<HTMLElement>('[data-slot="session-chat-panel"]')
        if (chat) observer.observe(chat)
        const current = composer()
        if (current && current !== observedComposer) {
          if (observedComposer) observer.unobserve(observedComposer)
          observedComposer = current
          observer.observe(current)
        }
      }

      const update = () => {
        observe()
        const chat = document.querySelector<HTMLElement>('[data-slot="session-chat-panel"]')
        const anchor = composer() ?? chat
        if (!anchor) return
        const rect = anchor.getBoundingClientRect()
        const chatRect = chat?.getBoundingClientRect()
        const gap = 12
        const margin = 8
        const width = 104
        const left = prefs.value.side === "right" ? rect.right + gap : rect.left - gap - width
        const fits = !chatRect || (left >= chatRect.left + margin && left + width <= chatRect.right - margin)
        setPosition({ left, top: rect.bottom, ready: true, fit: fits })
        const nextLane = document.querySelector<HTMLElement>('[data-component="session-composer-lane"]')
        if (nextLane !== lane()) setLane(nextLane ?? undefined)
      }

      onMount(() => {
        observer = new ResizeObserver(update)
        observe()
        const onResize = () => update()
        window.addEventListener("resize", onResize)
        update()
        onCleanup(() => {
          observer?.disconnect()
          window.removeEventListener("resize", onResize)
        })
      })

      createEffect(() => {
        props.input.session.key
        prefs.value.layout
        prefs.value.side
        update()
      })

      const toggle = () => prefs.update((draft) => { draft.collapsed = !draft.collapsed })
      const ariaLabel = () => `${ctx.t("aria")}: ${formatPill(snapshot())}. ${collapsed() ? ctx.t("expand") : ctx.t("collapse")}`
      const verticalVisible = () =>
        prefs.value.enabled &&
        prefs.value.layout === "vertical" &&
        props.input.active &&
        !ctx.layout.narrow() &&
        visible() &&
        position().fit
      const horizontalVisible = () =>
        prefs.value.enabled &&
        (prefs.value.layout === "horizontal" || (position().ready && !position().fit)) &&
        props.input.active &&
        !ctx.layout.narrow() &&
        visible()

      return (
        <>
          <Show when={verticalVisible()}>
            <Portal mount={document.body}>
              <aside
                class="oc-tps-overlay"
                data-ready={position().ready ? "true" : "false"}
                data-collapsed={collapsed() ? "true" : "false"}
                data-mode={ctx.appearance.mode()}
                aria-label={`${ctx.t("aria")}: ${formatPill(snapshot())}`}
                style={{
                  left: `${position().left}px`,
                  top: `${position().top}px`,
                }}
              >
                <button
                  type="button"
                  class="oc-tps-pill oc-tps-pill--vertical"
                  aria-label={ariaLabel()}
                  aria-expanded={!collapsed()}
                  onClick={toggle}
                >
                  <span class="oc-tps-row">
                    <span class="oc-tps-label">TPS</span>
                    <span class="oc-tps-value oc-tps-value--tps" data-live={live() ? "true" : "false"}>
                      {tpsValue()}
                    </span>
                  </span>
                  <Show when={!collapsed()}>
                    <span class="oc-tps-row">
                      <span class="oc-tps-label">AVG</span>
                      <span class="oc-tps-value">{avgValue()}</span>
                    </span>
                    <span class="oc-tps-row">
                      <span class="oc-tps-label">TTFT</span>
                      <span class="oc-tps-value">{ttftValue()}</span>
                    </span>
                  </Show>
                </button>
              </aside>
            </Portal>
          </Show>
          <Show when={horizontalVisible() ? lane() : undefined} keyed>
            {(mount) => (
              <Portal mount={mount}>
                <button
                  type="button"
                  class="oc-tps-pill oc-tps-pill--horizontal"
                  data-collapsed={collapsed() ? "true" : "false"}
                  data-mode={ctx.appearance.mode()}
                  aria-label={ariaLabel()}
                  aria-expanded={!collapsed()}
                  onClick={toggle}
                >
                  <span class="oc-tps-hcell">
                    <span class="oc-tps-label">TPS</span>
                    <span class="oc-tps-value oc-tps-value--tps" data-live={live() ? "true" : "false"}>
                      {tpsValue()}
                    </span>
                  </span>
                  <Show when={!collapsed()}>
                    <span class="oc-tps-hsep" />
                    <span class="oc-tps-hcell">
                      <span class="oc-tps-label">AVG</span>
                      <span class="oc-tps-value">{avgValue()}</span>
                    </span>
                    <span class="oc-tps-hsep" />
                    <span class="oc-tps-hcell">
                      <span class="oc-tps-label">TTFT</span>
                      <span class="oc-tps-value">{ttftValue()}</span>
                    </span>
                  </Show>
                </button>
              </Portal>
            )}
          </Show>
        </>
      )
    }

    const TpsSettings = () => (
      <ctx.ui.SettingsLayout title={ctx.t("title")} description={ctx.t("description")}>
        <ctx.ui.SettingsSection title={ctx.t("section")}>
          <ctx.ui.SettingsRow id="enabled" title={ctx.t("enabled")} description={ctx.t("enabled.description")}>
            <ctx.ui.Switch
              label={ctx.t("enabled")}
              hideLabel
              checked={prefs.value.enabled}
              onChange={(checked) => prefs.update((draft) => { draft.enabled = checked })}
            />
          </ctx.ui.SettingsRow>
          <ctx.ui.SettingsRow id="layout" title={ctx.t("layout")} description={ctx.t("layout.description")}>
            <ctx.ui.Select
              label={ctx.t("layout")}
              value={prefs.value.layout}
              options={[
                { value: "vertical" as const, label: ctx.t("layout.vertical") },
                { value: "horizontal" as const, label: ctx.t("layout.horizontal") },
              ]}
              onChange={(value) => prefs.update((draft) => { draft.layout = value })}
            />
          </ctx.ui.SettingsRow>
          <ctx.ui.SettingsRow id="side" title={ctx.t("side")} description={ctx.t("side.description")}>
            <ctx.ui.Select
              label={ctx.t("side")}
              value={prefs.value.side}
              options={[
                { value: "left" as const, label: ctx.t("side.left") },
                { value: "right" as const, label: ctx.t("side.right") },
              ]}
              onChange={(value) => prefs.update((draft) => { draft.side = value })}
            />
          </ctx.ui.SettingsRow>
        </ctx.ui.SettingsSection>
      </ctx.ui.SettingsLayout>
    )

    ctx.add(Style, railCss)
    ctx.add(Slot, {
      at: "session.header",
      render: (input) => <TpsOverlay input={input} />,
    })
    ctx.add(SettingsPage, {
      id: "opencode-tps",
      icon: ctx.icons.gauge,
      get title() {
        return ctx.t("title")
      },
      get entries() {
        return [
          { id: "enabled", title: ctx.t("enabled"), description: ctx.t("enabled.description") },
          { id: "layout", title: ctx.t("layout"), description: ctx.t("layout.description") },
          { id: "side", title: ctx.t("side"), description: ctx.t("side.description") },
        ]
      },
      render: () => <TpsSettings />,
    })
    ctx.add(Command, () => ({
      id: "toggle",
      get title() {
        return ctx.t("command.toggle")
      },
      run: () => prefs.update((draft) => { draft.enabled = !draft.enabled }),
    }))
  },
})
