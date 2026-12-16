import type { Snapshot } from "./tracker"

export function formatRate(value: number | undefined) {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return undefined
  if (value >= 100) return Math.round(value).toString()
  if (value >= 10) return value.toFixed(1)
  return value.toFixed(2)
}

export function formatTtft(ms: number | undefined) {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return undefined
  return `${(ms / 1000).toFixed(1)}s`
}

export function formatTokens(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

export function formatPill(snapshot: Pick<Snapshot, "liveTps" | "avgTps" | "avgTtftMs">) {
  const live = formatRate(snapshot.liveTps) ?? "-"
  const avg = formatRate(snapshot.avgTps) ?? "-"
  const ttft = formatTtft(snapshot.avgTtftMs) ?? "-"
  return `TPS ${live} · AVG ${avg} · TTFT ${ttft}`
}
