function formatRate(value) {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return undefined
  if (value >= 100) return Math.round(value).toString()
  if (value >= 10) return value.toFixed(1)
  return value.toFixed(2)
}

function formatTtft(ms) {
  if (ms === undefined || !Number.isFinite(ms) || ms < 0) return undefined
  return `${(ms / 1000).toFixed(1)}s`
}

function formatTokens(value) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}k`
  return String(value)
}

function formatPill(snapshot) {
  const live = formatRate(snapshot.liveTps) ?? "-"
  const avg = formatRate(snapshot.avgTps) ?? "-"
  const ttft = formatTtft(snapshot.avgTtftMs) ?? "-"
  return `TPS ${live} · AVG ${avg} · TTFT ${ttft}`
}

function formatRateFixed(value) {
  if (value === undefined || !Number.isFinite(value) || value <= 0) return "-"
  return value.toFixed(1)
}

function formatPillFixed(snapshot) {
  return `TPS ${formatRateFixed(snapshot.liveTps)} · AVG ${formatRateFixed(snapshot.avgTps)} · TTFT ${formatTtft(snapshot.avgTtftMs) ?? "-"}`
}

module.exports = {
  formatRate,
  formatRateFixed,
  formatTtft,
  formatTokens,
  formatPill,
  formatPillFixed,
}
