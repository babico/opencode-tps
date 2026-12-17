const CHAT_MAX_WIDTH = 720
const OVERLAY_WIDTH = 104
const OVERLAY_GAP = 8
const OVERLAY_MARGIN = 16
const OVERLAY_BOTTOM = 20

function computeVerticalPlacement(state) {
  if (!state.enabled || state.layout !== "vertical") return null
  if (!state.headerVisible || state.narrow || state.regionOpen) return null
  if (typeof state.viewportWidth !== "number" || !Number.isFinite(state.viewportWidth)) return null
  const edge = (state.viewportWidth - CHAT_MAX_WIDTH) / 2 - (OVERLAY_WIDTH + OVERLAY_GAP)
  if (!Number.isFinite(edge) || edge < OVERLAY_MARGIN) return null
  return { side: state.side === "left" ? "left" : "right", edge }
}

function shouldShowComposerPill(state) {
  if (!state.enabled) return false
  if (!state.headerVisible) return false
  if (typeof state.viewportWidth !== "number" || !Number.isFinite(state.viewportWidth)) return false
  if (state.layout === "vertical" && state.placement) return false
  return true
}

module.exports = {
  CHAT_MAX_WIDTH,
  OVERLAY_WIDTH,
  OVERLAY_GAP,
  OVERLAY_MARGIN,
  OVERLAY_BOTTOM,
  computeVerticalPlacement,
  shouldShowComposerPill,
}
