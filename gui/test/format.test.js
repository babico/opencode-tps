import { expect, test } from "bun:test"
import { formatPill, formatPillFixed, formatRate, formatTokens, formatTtft } from "../format.js"

test("formatRate uses the TUI thresholds", () => {
  expect(formatRate(123.4)).toBe("123")
  expect(formatRate(12.34)).toBe("12.3")
  expect(formatRate(9.876)).toBe("9.88")
  expect(formatRate(0)).toBeUndefined()
  expect(formatRate(undefined)).toBeUndefined()
})

test("formatTtft renders one decimal of seconds", () => {
  expect(formatTtft(1_234)).toBe("1.2s")
  expect(formatTtft(undefined)).toBeUndefined()
})

test("formatTokens compacts thousands and millions", () => {
  expect(formatTokens(999)).toBe("999")
  expect(formatTokens(1_842)).toBe("1.8k")
  expect(formatTokens(1_234_567)).toBe("1.2M")
})

test("formatPill shows dashes for missing values", () => {
  expect(formatPill({ liveTps: 42.34, avgTps: 38.1, avgTtftMs: 1_234 })).toBe(
    "TPS 42.3 · AVG 38.1 · TTFT 1.2s",
  )
  expect(formatPill({})).toBe("TPS - · AVG - · TTFT -")
})

test("formatPillFixed always uses one decimal", () => {
  expect(formatPillFixed({ liveTps: 9.876, avgTps: 123.4, avgTtftMs: 1_234 })).toBe(
    "TPS 9.9 · AVG 123.4 · TTFT 1.2s",
  )
  expect(formatPillFixed({})).toBe("TPS - · AVG - · TTFT -")
})
