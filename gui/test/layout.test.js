import { expect, test } from "bun:test"
import {
  computeVerticalPlacement,
  computeOverlayPin,
  shouldShowComposerPill,
  COMPOSER_GAP,
  OVERLAY_GAP,
  OVERLAY_HEIGHT,
  OVERLAY_WIDTH,
} from "../layout.js"

const base = {
  enabled: true,
  layout: "vertical",
  side: "right",
  chatActive: true,
  narrow: false,
  regionOpen: false,
  viewportWidth: 1400,
}

test("vertical placement follows the centered 720pt composer column", () => {
  expect(computeVerticalPlacement(base)).toEqual({ side: "right", edge: 228 })
  expect(computeVerticalPlacement({ ...base, side: "left" })).toEqual({ side: "left", edge: 228 })
  expect(computeVerticalPlacement({ ...base, viewportWidth: 1000 })).toEqual({ side: "right", edge: 28 })
  expect(OVERLAY_WIDTH + OVERLAY_GAP + 228 + 360).toBe(700)
  expect(OVERLAY_HEIGHT).toBe(89)
})

test("vertical placement hides below the minimum fit width", () => {
  expect(computeVerticalPlacement({ ...base, viewportWidth: 976 })).toEqual({ side: "right", edge: 16 })
  expect(computeVerticalPlacement({ ...base, viewportWidth: 975 })).toBeNull()
  expect(computeVerticalPlacement({ ...base, viewportWidth: null })).toBeNull()
})

test("vertical placement requires an active chat route, vertical layout and room", () => {
  expect(computeVerticalPlacement({ ...base, chatActive: false })).toBeNull()
  expect(computeVerticalPlacement({ ...base, narrow: true })).toBeNull()
  expect(computeVerticalPlacement({ ...base, regionOpen: true })).toBeNull()
  expect(computeVerticalPlacement({ ...base, enabled: false })).toBeNull()
  expect(computeVerticalPlacement({ ...base, layout: "horizontal" })).toBeNull()
})

test("overlay pin offsets outside the 720pt composer-before column", () => {
  const offset = -(OVERLAY_WIDTH + OVERLAY_GAP)
  expect(computeOverlayPin("left")).toEqual({ left: offset, top: COMPOSER_GAP })
  expect(computeOverlayPin("right")).toEqual({ right: offset, top: COMPOSER_GAP })
  expect(offset).toBe(-112)
  expect(COMPOSER_GAP).toBe(8)
})

test("composer pill shows only as a measured chat-screen fallback", () => {
  const placement = computeVerticalPlacement(base)
  expect(shouldShowComposerPill({ ...base, placement })).toBe(false)
  expect(shouldShowComposerPill({ ...base, placement: null, narrow: true })).toBe(true)
  expect(shouldShowComposerPill({ ...base, placement: null, regionOpen: true })).toBe(true)
  expect(shouldShowComposerPill({ ...base, layout: "horizontal", placement: null })).toBe(true)
  expect(shouldShowComposerPill({ ...base, placement: null, chatActive: false })).toBe(false)
  expect(shouldShowComposerPill({ ...base, placement: null, viewportWidth: null })).toBe(false)
  expect(shouldShowComposerPill({ ...base, placement: null, enabled: false })).toBe(false)
})
