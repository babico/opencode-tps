const STREAM_WINDOW_MS = 5_000
const LIVE_STALE_MS = 1_500
const SINGLE_SAMPLE_MS = 1_000

/**
 * @typedef {{ at: number, tokens: number }} StreamSample
 * @typedef {{
 *   sessionKey: string,
 *   requestStartAt: number,
 *   firstResponseAt?: number,
 *   lastToolCallAt?: number,
 *   estimatedTokens?: number,
 * }} StepTiming
 * @typedef {{ totalTokens: number, totalDurationMs: number, totalTtftMs: number, stepCount: number }} SessionAverage
 * @typedef {{ tokens: number, durationMs: number, ttftMs: number }} LastStep
 * @typedef {{ liveTps?: number, avgTps?: number, avgTtftMs?: number, lastStep?: LastStep }} Snapshot
 */

/**
 * @param {string} delta
 * @returns {number}
 */
function estimateTokens(delta) {
  return Math.max(1, Math.ceil(new TextEncoder().encode(delta).byteLength / 5))
}

/**
 * @param {StreamSample[]} samples
 * @param {number} [tailAt]
 * @returns {number}
 */
function activeDuration(samples, tailAt) {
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

function createTracker() {
  /** @type {Map<string, StreamSample[]>} */
  const samples = new Map()
  /** @type {Map<string, number>} */
  const requestStarts = new Map()
  /** @type {Map<string, StepTiming>} */
  const timings = new Map()
  /** @type {Map<string, SessionAverage>} */
  const averages = new Map()
  /** @type {Map<string, LastStep>} */
  const lastSteps = new Map()

  /**
   * @param {string} sessionKey
   */
  function clearLive(sessionKey) {
    samples.delete(sessionKey)
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   * @param {string} text
   * @param {number} at
   */
  function appendSample(sessionKey, messageID, text, at) {
    const list = samples.get(sessionKey) ?? []
    while (list.length > 0 && at - list[0].at > STREAM_WINDOW_MS) list.shift()
    const tokens = estimateTokens(text)
    list.push({ at, tokens })
    samples.set(sessionKey, list)
    const timing = timings.get(messageID)
    if (timing) {
      timing.estimatedTokens = (timing.estimatedTokens ?? 0) + tokens
      if (timing.firstResponseAt === undefined) timing.firstResponseAt = at
    }
  }

  /**
   * @param {string} sessionKey
   * @param {number} at
   */
  function executionStarted(sessionKey, at) {
    requestStarts.set(sessionKey, at)
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   * @param {number} at
   */
  function stepStarted(sessionKey, messageID, at) {
    timings.set(messageID, {
      sessionKey,
      requestStartAt: requestStarts.get(sessionKey) ?? at,
    })
    requestStarts.delete(sessionKey)
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   * @param {string} text
   * @param {number} at
   */
  function delta(sessionKey, messageID, text, at) {
    appendSample(sessionKey, messageID, text, at)
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   * @param {number} at
   */
  function toolInputStarted(sessionKey, messageID, at) {
    clearLive(sessionKey)
    const timing = timings.get(messageID)
    if (!timing) return
    if (timing.firstResponseAt === undefined) timing.firstResponseAt = at
  }

  /**
   * @param {string} _sessionKey
   * @param {string} messageID
   * @param {string} text
   * @param {number} at
   */
  function toolInputDelta(_sessionKey, messageID, text, at) {
    const timing = timings.get(messageID)
    if (!timing) return
    timing.estimatedTokens = (timing.estimatedTokens ?? 0) + estimateTokens(text)
    if (timing.firstResponseAt === undefined) timing.firstResponseAt = at
  }

  /**
   * @param {string} _sessionKey
   * @param {string} messageID
   * @param {number} at
   */
  function toolCalled(_sessionKey, messageID, at) {
    const timing = timings.get(messageID)
    if (!timing) return
    timing.lastToolCallAt = at
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   * @param {number} at
   * @param {{ output?: number, reasoning?: number } | undefined} tokens
   * @param {string | undefined} finish
   */
  function stepEnded(sessionKey, messageID, at, tokens, finish) {
    const timing = timings.get(messageID)
    if (timing?.firstResponseAt !== undefined) {
      const reportedTokens = (tokens?.output ?? 0) + (tokens?.reasoning ?? 0)
      const totalTokens = reportedTokens > 0 ? reportedTokens : (timing.estimatedTokens ?? 0)
      const endAt = finish === "tool-calls" ? (timing.lastToolCallAt ?? at) : at
      const durationMs = Math.max(endAt - timing.firstResponseAt, 1)
      const ttftMs = Math.max(timing.firstResponseAt - timing.requestStartAt, 0)
      const totals = averages.get(sessionKey) ?? {
        totalTokens: 0,
        totalDurationMs: 0,
        totalTtftMs: 0,
        stepCount: 0,
      }
      averages.set(sessionKey, {
        totalTokens: totals.totalTokens + totalTokens,
        totalDurationMs: totals.totalDurationMs + (totalTokens > 0 ? durationMs : 0),
        totalTtftMs: totals.totalTtftMs + ttftMs,
        stepCount: totals.stepCount + 1,
      })
      if (totalTokens > 0) lastSteps.set(sessionKey, { tokens: totalTokens, durationMs, ttftMs })
    }
    timings.delete(messageID)
  }

  /**
   * @param {string} sessionKey
   * @param {string} messageID
   */
  function stepFailed(sessionKey, messageID) {
    timings.delete(messageID)
    clearLive(sessionKey)
  }

  /**
   * @param {string} sessionKey
   */
  function dropTimings(sessionKey) {
    for (const [messageID, timing] of timings) {
      if (timing.sessionKey === sessionKey) timings.delete(messageID)
    }
  }

  /**
   * @param {string} sessionKey
   */
  function executionEnded(sessionKey) {
    requestStarts.delete(sessionKey)
    dropTimings(sessionKey)
    clearLive(sessionKey)
  }

  /**
   * @param {string} sessionKey
   */
  function forget(sessionKey) {
    samples.delete(sessionKey)
    requestStarts.delete(sessionKey)
    averages.delete(sessionKey)
    lastSteps.delete(sessionKey)
    dropTimings(sessionKey)
  }

  /**
   * @param {number} now
   * @returns {boolean}
   */
  function prune(now) {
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

  /**
   * @param {string} sessionKey
   * @param {number} now
   * @param {boolean} running
   * @returns {Snapshot}
   */
  function snapshot(sessionKey, now, running) {
    /** @type {Snapshot} */
    const result = {}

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
    toolInputDelta,
    toolCalled,
    stepEnded,
    stepFailed,
    executionEnded,
    forget,
    prune,
    snapshot,
  }
}

module.exports = {
  createTracker,
  estimateTokens,
  STREAM_WINDOW_MS,
  LIVE_STALE_MS,
  SINGLE_SAMPLE_MS,
}
