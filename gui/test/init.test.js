import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const requireLocal = createRequire(import.meta.url)
const initSource = readFileSync(new URL("../init.js", import.meta.url), "utf8")

const signal = () => ({ Connect: () => ({ Disconnect() {} }), Fire() {}, Version: () => 0 })

test("subscribes to the window's active server instead of all servers", () => {
  let windowFactory
  const eventCalls = []
  const ctx = {
    services: {
      Server: {
        OnEvent(prefix, options) {
          eventCalls.push({ prefix, options })
          return signal()
        },
      },
      Sessions: {
        Changed: signal(),
        Get: () => null,
      },
      Store: {
        Value: () => ({ Get: () => ({}), Set() {}, Version: () => 0, Changed: signal() }),
      },
      I18n: {
        Changed: signal(),
        T: (key) => key,
        Locale: () => ({ id: "en" }),
      },
      Layout: {
        Narrow: () => false,
        RegionOpen: () => false,
      },
      System: { Now: () => 0 },
      App: {
        RouteChanged: signal(),
        Route: () => ({ kind: "session" }),
      },
    },
    CreateSignal: signal,
    Disposing: signal(),
    AddSlot() {},
    AddComposerPill() {},
    AddSettingsPage() {},
    AddCommand() {},
  }

  const fakeRequire = (specifier) => {
    if (specifier === "@opencode/plugin") {
      return {
        defineWindow(factory) {
          windowFactory = factory
          return factory
        },
      }
    }
    if (specifier === "@opencode/ui") return {}
    if (specifier.startsWith("./")) return requireLocal(specifier.replace("./", "../"))
    return requireLocal(specifier)
  }

  const module = { exports: {} }
  const task = { delay() {}, defer() {} }
  new Function("require", "module", "exports", "task", initSource)(
    fakeRequire,
    module,
    module.exports,
    task,
  )

  expect(typeof windowFactory).toBe("function")
  windowFactory(ctx)

  expect(eventCalls).toEqual([{ prefix: "session.", options: undefined }])
})
