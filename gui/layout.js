const CHAT_MAX_WIDTH = 720
const OVERLAY_WIDTH = 104
const OVERLAY_GAP = 8
const OVERLAY_MARGIN = 16
const OVERLAY_HEIGHT = 89
const COMPOSER_GAP = 8

/**
 * @typedef {{
 *   enabled: boolean,
 *   layout: "vertical" | "horizontal",
 *   side: "left" | "right",
 *   viewportWidth: number | null,
 *   chatActive: boolean,
 *   narrow: boolean,
 *   regionOpen: boolean,
 * }} PlacementState
 * @typedef {{ side: "left" | "right", edge: number }} Placement
 * @typedef {{ left?: number, right?: number, top: number }} OverlayPin
 */

/**
 * @param {PlacementState} state
 * @returns {Placement | null}
 */
function computeVerticalPlacement(state) {
  if (!state.enabled || state.layout !== "vertical") return null
  if (!state.chatActive || state.narrow || state.regionOpen) return null
  if (typeof state.viewportWidth !== "number" || !Number.isFinite(state.viewportWidth)) return null
  const edge = (state.viewportWidth - CHAT_MAX_WIDTH) / 2 - (OVERLAY_WIDTH + OVERLAY_GAP)
  if (!Number.isFinite(edge) || edge < OVERLAY_MARGIN) return null
  return { side: state.side === "left" ? "left" : "right", edge }
}

/**
 * @param {"left" | "right"} side
 * @returns {OverlayPin}
 */
function computeOverlayPin(side) {
  const offset = -(OVERLAY_WIDTH + OVERLAY_GAP)
  const top = COMPOSER_GAP
  if (side === "left") return { left: offset, top }
  return { right: offset, top }
}

/**
 * @param {{
 *   enabled: boolean,
 *   layout: "vertical" | "horizontal",
 *   chatActive: boolean,
 *   viewportWidth: number | null,
 *   placement: Placement | null,
 * }} state
 * @returns {boolean}
 */
function shouldShowComposerPill(state) {
  if (!state.enabled || !state.chatActive) return false
  if (typeof state.viewportWidth !== "number" || !Number.isFinite(state.viewportWidth)) return false
  if (state.layout === "vertical" && state.placement) return false
  return true
}

module.exports = {
  CHAT_MAX_WIDTH,
  OVERLAY_WIDTH,
  OVERLAY_GAP,
  OVERLAY_MARGIN,
  OVERLAY_HEIGHT,
  COMPOSER_GAP,
  computeVerticalPlacement,
  computeOverlayPin,
  shouldShowComposerPill,
}
