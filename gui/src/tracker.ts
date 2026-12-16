type StreamSample = {
  at: number
  tokens: number
}

type StepTiming = {
  sessionKey: string
  requestStartAt: number
  firstResponseAt?: number
  lastToolCallAt?: number
}

type SessionAverage = {
  totalTokens: number
  totalDurationMs: number
  totalTtftMs: number
  stepCount: number
}

export type LastStep = {
  tokens: number
  durationMs: number
  ttftMs: number
}

export type Snapshot = {
  liveTps?: number
  avgTps?: number
  avgTtftMs?: number
  lastStep?: LastStep
}

export const STREAM_WINDOW_MS = 5_000
export const LIVE_STALE_MS = 1_500
export const SINGLE_SAMPLE_MS = 1_000

export function estimateTokens(delta: string) {
  return Math.max(1, Math.ceil(new TextEncoder().encode(delta).byteLength / 5))
}

function activeDuration(samples: StreamSample[], tailAt?: number) {
  if (samples.length === 0) return 0
  if (samples.length === 1) {
    const tailDuration = tailAt ? Math.max(0, tailAt - samples[0].at) : SINGLE_SAMPLE_MS
    return Math.min(Math.max(tailDuration, 250), SINGLE_SAMPLE_MS)
  }

  let duration = 0
  for (let i = 1; i < samples.length; i++) {
    duration += Math.max(0, samples[i].at - samples[i - 1].at)
  }
  if (tailAt) duration += Math.max(0, tailAt - samples[samples.length - 1].at)
  return Math.max(duration, SINGLE_SAMPLE_MS)
}

export function createTracker() {
  const samples = new Map<string, StreamSample[]>()
  const requestStarts = new Map<string, number>()
  const timings = new Map<string, StepTiming>()
  const averages = new Map<string, SessionAverage>()
  const lastSteps = new Map<string, LastStep>()

  const clearLive = (sessionKey: string) => {
    samples.delete(sessionKey)
  }

  const appendSample = (sessionKey: string, messageID: string, text: string, at: number) => {
    const list = samples.get(sessionKey) ?? []
    while (list.length > 0 && at - list[0].at > STREAM_WINDOW_MS) list.shift()
    list.push({ at, tokens: estimateTokens(text) })
    samples.set(sessionKey, list)
    const timing = timings.get(messageID)
    if (timing && timing.firstResponseAt === undefined) timing.firstResponseAt = at
  }

  const executionStarted = (sessionKey: string, at: number) => {
    requestStarts.set(sessionKey, at)
  }

  const stepStarted = (sessionKey: string, messageID: string, at: number) => {
    timings.set(messageID, {
      sessionKey,
      requestStartAt: requestStarts.get(sessionKey) ?? at,
    })
    requestStarts.delete(sessionKey)
  }

  const delta = (sessionKey: string, messageID: string, text: string, at: number) => {
    appendSample(sessionKey, messageID, text, at)
  }

  const toolInputStarted = (sessionKey: string, messageID: string, at: number) => {
    clearLive(sessionKey)
    const timing = timings.get(messageID)
    if (!timing) return
    if (timing.firstResponseAt === undefined) timing.firstResponseAt = at
  }

  const toolCalled = (_sessionKey: string, messageID: string, at: number) => {
    const timing = timings.get(messageID)
    if (!timing) return
    timing.lastToolCallAt = at
  }

  const stepEnded = (
    sessionKey: string,
    messageID: string,
    at: number,
    tokens: { output: number; reasoning: number },
    finish: string,
  ) => {
    const timing = timings.get(messageID)
    if (timing?.firstResponseAt !== undefined) {
      const totalTokens = tokens.output + tokens.reasoning
      const endAt = finish === "tool-calls" ? timing.lastToolCallAt ?? at : at
      const durationMs = Math.max(endAt - timing.firstResponseAt, 1)
      const ttftMs = Math.max(timing.firstResponseAt - timing.requestStartAt, 0)
      if (totalTokens > 0) {
        const totals = averages.get(sessionKey) ?? {
          totalTokens: 0,
          totalDurationMs: 0,
          totalTtftMs: 0,
          stepCount: 0,
        }
        averages.set(sessionKey, {
          totalTokens: totals.totalTokens + totalTokens,
          totalDurationMs: totals.totalDurationMs + durationMs,
          totalTtftMs: totals.totalTtftMs + ttftMs,
          stepCount: totals.stepCount + 1,
        })
        lastSteps.set(sessionKey, { tokens: totalTokens, durationMs, ttftMs })
      }
    }
    timings.delete(messageID)
  }

  const stepFailed = (sessionKey: string, messageID: string) => {
    timings.delete(messageID)
    clearLive(sessionKey)
  }

  const dropTimings = (sessionKey: string) => {
    for (const [messageID, timing] of timings) {
      if (timing.sessionKey === sessionKey) timings.delete(messageID)
    }
  }

  const executionEnded = (sessionKey: string) => {
    requestStarts.delete(sessionKey)
    dropTimings(sessionKey)
    clearLive(sessionKey)
  }

  const forget = (sessionKey: string) => {
    samples.delete(sessionKey)
    requestStarts.delete(sessionKey)
    averages.delete(sessionKey)
    lastSteps.delete(sessionKey)
    dropTimings(sessionKey)
  }

  const prune = (now: number) => {
    let changed = false
    for (const [sessionKey, list] of samples) {
      const current = list.filter((sample) => now - sample.at <= STREAM_WINDOW_MS)
      if (current.length === list.length) continue
      changed = true
      if (current.length > 0) samples.set(sessionKey, current)
      else samples.delete(sessionKey)
    }
    return changed || samples.size > 0
  }

  const snapshot = (sessionKey: string, now: number, running: boolean): Snapshot => {
    const result: Snapshot = {}

    if (running) {
      const current = (samples.get(sessionKey) ?? []).filter((sample) => now - sample.at <= STREAM_WINDOW_MS)
      const last = current[current.length - 1]
      if (last && now - last.at <= LIVE_STALE_MS) {
        const tokens = current.reduce((sum, sample) => sum + sample.tokens, 0)
        const durationSeconds = activeDuration(current, now) / 1000
        if (durationSeconds > 0) result.liveTps = tokens / durationSeconds
      }
    }

    const totals = averages.get(sessionKey)
    if (totals && totals.totalTokens > 0 && totals.totalDurationMs > 0) {
      result.avgTps = totals.totalTokens / (totals.totalDurationMs / 1000)
    }
    if (totals && totals.stepCount > 0) {
      result.avgTtftMs = totals.totalTtftMs / totals.stepCount
    }

    const lastStep = lastSteps.get(sessionKey)
    if (lastStep) result.lastStep = { ...lastStep }

    return result
  }

  return {
    executionStarted,
    stepStarted,
    delta,
    toolInputStarted,
    toolCalled,
    stepEnded,
    stepFailed,
    executionEnded,
    forget,
    prune,
    snapshot,
  }
}
