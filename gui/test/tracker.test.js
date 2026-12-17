import { expect, test } from "bun:test"
import { createTracker, estimateTokens, LIVE_STALE_MS, STREAM_WINDOW_MS } from "../tracker.js"

const key = "sidecar\nsession-1"
const message = "message-1"

function started() {
  const tracker = createTracker()
  tracker.executionStarted(key, 1_000)
  tracker.stepStarted(key, message, 1_000)
  return tracker
}

test("live TPS uses the 5s window and goes stale", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  expect(tracker.snapshot(key, 2_500, true).liveTps).toBe(10)
  expect(tracker.snapshot(key, 1_500 + LIVE_STALE_MS + 1, true).liveTps).toBeUndefined()
  expect(tracker.snapshot(key, 2_500, false).liveTps).toBeUndefined()
})

test("step end accumulates session AVG and average TTFT", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepEnded(key, message, 3_500, { output: 20, reasoning: 0 }, "stop")

  tracker.executionStarted(key, 4_000)
  tracker.stepStarted(key, "message-2", 4_000)
  tracker.delta(key, "message-2", "x".repeat(50), 4_500)
  tracker.stepEnded(key, "message-2", 6_500, { output: 10, reasoning: 10 }, "stop")

  const snapshot = tracker.snapshot(key, 7_000, true)
  expect(snapshot.avgTps).toBe(10)
  expect(snapshot.avgTtftMs).toBe(500)
  expect(snapshot.lastStep).toEqual({ tokens: 20, durationMs: 2_000, ttftMs: 500 })
})

test("step end falls back to estimated tokens when usage is missing", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepEnded(key, message, 3_500, { output: 0, reasoning: 0 }, "stop")
  const snapshot = tracker.snapshot(key, 4_000, false)
  expect(snapshot.avgTps).toBe(5)
  expect(snapshot.avgTtftMs).toBe(500)
  expect(snapshot.lastStep).toEqual({ tokens: 10, durationMs: 2_000, ttftMs: 500 })
})

test("tool-only steps without token usage still contribute TTFT", () => {
  const tracker = started()
  tracker.toolInputStarted(key, message, 1_500)
  tracker.stepEnded(key, message, 2_000, { output: 0, reasoning: 0 }, "stop")
  const snapshot = tracker.snapshot(key, 2_100, false)
  expect(snapshot.avgTps).toBeUndefined()
  expect(snapshot.avgTtftMs).toBe(500)
  expect(snapshot.lastStep).toBeUndefined()
})

test("tool input deltas feed average token fallback without live samples", () => {
  const tracker = started()
  tracker.toolInputStarted(key, message, 1_500)
  tracker.toolInputDelta(key, message, "x".repeat(50), 1_600)
  tracker.stepEnded(key, message, 2_500, { output: 0, reasoning: 0 }, "stop")
  const snapshot = tracker.snapshot(key, 2_600, false)
  expect(snapshot.liveTps).toBeUndefined()
  expect(snapshot.avgTps).toBe(10)
  expect(snapshot.avgTtftMs).toBe(500)
})

test("tool-call steps end at the last tool call", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.toolCalled(key, message, 2_500)
  tracker.stepEnded(key, message, 3_000, { output: 10, reasoning: 0 }, "tool-calls")
  expect(tracker.snapshot(key, 3_100, false).lastStep).toEqual({
    tokens: 10,
    durationMs: 1_000,
    ttftMs: 500,
  })
})

test("tool input marks the first response and clears live samples", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  expect(tracker.snapshot(key, 1_600, true).liveTps).toBeGreaterThan(0)
  tracker.stepStarted(key, "message-2", 1_000)
  tracker.toolInputStarted(key, "message-2", 2_000)
  expect(tracker.snapshot(key, 2_100, true).liveTps).toBeUndefined()
  tracker.stepEnded(key, "message-2", 2_500, { output: 5, reasoning: 0 }, "stop")
  expect(tracker.snapshot(key, 2_600, false).avgTtftMs).toBe(1_000)
})

test("execution end clears live samples and request starts", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.executionEnded(key)
  expect(tracker.snapshot(key, 1_600, true).liveTps).toBeUndefined()
})

test("failed steps do not add averages", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepFailed(key, message)
  expect(tracker.snapshot(key, 1_600, true)).toEqual({})
})

test("late deltas after a step end do not corrupt averages", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepEnded(key, message, 3_500, { output: 20, reasoning: 0 }, "stop")
  tracker.delta(key, message, "x".repeat(50), 3_600)
  expect(tracker.snapshot(key, 3_700, false).avgTps).toBe(10)
  expect(tracker.snapshot(key, 3_700, false).lastStep?.tokens).toBe(20)
})

test("sessions keep separate metrics", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepEnded(key, message, 3_500, { output: 20, reasoning: 0 }, "stop")
  expect(tracker.snapshot("sidecar\nsession-2", 4_000, false)).toEqual({})
})

test("prune and forget drop old session data", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.prune(1_500 + STREAM_WINDOW_MS + 1)
  expect(tracker.snapshot(key, 1_500 + STREAM_WINDOW_MS + 1, true).liveTps).toBeUndefined()
  tracker.stepEnded(key, message, 3_500, { output: 20, reasoning: 0 }, "stop")
  tracker.forget(key)
  expect(tracker.snapshot(key, 4_000, false)).toEqual({})
})

test("estimateTokens counts UTF-8 bytes", () => {
  expect(estimateTokens("aaaaa")).toBe(1)
  expect(estimateTokens("şşş")).toBe(2)
  expect(estimateTokens("x".repeat(51))).toBe(11)
})

test("TTFT is measured from each step's own start", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.stepEnded(key, message, 3_000, { output: 20, reasoning: 0 }, "stop")

  tracker.stepStarted(key, "message-2", 10_000)
  tracker.toolInputStarted(key, "message-2", 10_500)
  tracker.stepEnded(key, "message-2", 11_000, { output: 5, reasoning: 0 }, "stop")

  expect(tracker.snapshot(key, 11_100, false).lastStep).toEqual({
    tokens: 5,
    durationMs: 500,
    ttftMs: 500,
  })
})

test("execution end drops an interrupted step's timing", () => {
  const tracker = started()
  tracker.delta(key, message, "x".repeat(50), 1_500)
  tracker.executionEnded(key)
  tracker.stepEnded(key, message, 3_000, { output: 20, reasoning: 0 }, "stop")
  expect(tracker.snapshot(key, 3_100, false)).toEqual({})
})

test("prune reports whether a tick is needed", () => {
  const tracker = started()
  expect(tracker.prune(2_000)).toBe(false)
  tracker.delta(key, message, "x".repeat(50), 1_500)
  expect(tracker.prune(2_000)).toBe(true)
  expect(tracker.prune(1_500 + STREAM_WINDOW_MS + 1)).toBe(true)
  expect(tracker.prune(1_500 + STREAM_WINDOW_MS + 2)).toBe(false)
})

test("a __proto__ message ID cannot outlive execution end", () => {
  const tracker = createTracker()
  tracker.executionStarted(key, 1_000)
  tracker.stepStarted(key, "__proto__", 1_000)
  tracker.delta(key, "__proto__", "x".repeat(50), 1_500)
  tracker.executionEnded(key)
  tracker.stepEnded(key, "__proto__", 3_000, { output: 20, reasoning: 0 }, "stop")
  expect(tracker.snapshot(key, 3_100, false)).toEqual({})
})
