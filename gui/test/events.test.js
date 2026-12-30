import { expect, test } from "bun:test"
import { subscribeSessionEvents } from "../events.js"

function fakeServer(isLocal, calls) {
  return {
    IsLocal: () => isLocal,
    OnEvent(prefix, options) {
      calls.push({ prefix, options })
      if (!isLocal && options && options.server === "*") {
        throw new Error("Remote plugin cannot subscribe to events from another server")
      }
      return {
        Connect(handler) {
          calls.push({ connected: handler })
          return "connected"
        },
      }
    },
  }
}

test("local window subscribes to session events from every server", () => {
  const calls = []
  const handler = () => {}
  const result = subscribeSessionEvents(fakeServer(true, calls), handler)
  expect(result).toBe("connected")
  expect(calls).toEqual([{ prefix: "session.", options: { server: "*" } }, { connected: handler }])
})

test("remote window subscribes only to its active server", () => {
  const calls = []
  const handler = () => {}
  const result = subscribeSessionEvents(fakeServer(false, calls), handler)
  expect(result).toBe("connected")
  expect(calls).toEqual([{ prefix: "session.", options: undefined }, { connected: handler }])
})
