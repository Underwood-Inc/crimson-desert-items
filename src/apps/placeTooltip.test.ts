import { describe, expect, test } from 'vitest'
import { placeBesideAnchorAvoiding, placeFollowCursor } from '../molecules/tooltip/placeTooltip.ts'

describe('placeFollowCursor', () => {
  test('places the tooltip below and to the right of the cursor', () => {
    expect(
      placeFollowCursor({
        cursorX: 100,
        cursorY: 80,
        width: 200,
        height: 120,
        viewportWidth: 1200,
        viewportHeight: 800,
      }),
    ).toEqual({ left: 116, top: 96 })
  })

  test('flips to stay on screen', () => {
    const placed = placeFollowCursor({
      cursorX: 1100,
      cursorY: 740,
      width: 200,
      height: 120,
      viewportWidth: 1200,
      viewportHeight: 800,
    })
    expect(placed.left + 200).toBeLessThanOrEqual(1192)
    expect(placed.top + 120).toBeLessThanOrEqual(792)
    expect(placed.left).toBeGreaterThanOrEqual(8)
    expect(placed.top).toBeGreaterThanOrEqual(8)
  })

  test('avoids covering the inspected row when a free side exists', () => {
    const avoid = { left: 40, top: 100, right: 900, bottom: 156, width: 860, height: 56 }
    const placed = placeFollowCursor({
      cursorX: 200,
      cursorY: 120,
      width: 280,
      height: 180,
      viewportWidth: 1200,
      viewportHeight: 800,
      avoid,
    })
    const overlaps =
      placed.left < avoid.right &&
      placed.left + 280 > avoid.left &&
      placed.top < avoid.bottom &&
      placed.top + 180 > avoid.top
    expect(overlaps).toBe(false)
  })

  test('keeps a tall tooltip off a full-width row when the lower viewport is free', () => {
    const avoid = { left: 16, top: 220, right: 1424, bottom: 332, width: 1408, height: 112 }
    const placed = placeFollowCursor({
      cursorX: 90,
      cursorY: 250,
      width: 380,
      height: 420,
      viewportWidth: 1440,
      viewportHeight: 900,
      avoid,
    })
    const overlaps =
      placed.left < avoid.right &&
      placed.left + 380 > avoid.left &&
      placed.top < avoid.bottom &&
      placed.top + 420 > avoid.top
    expect(overlaps).toBe(false)
  })
})

describe('placeBesideAnchorAvoiding', () => {
  test('places beside a chip without overlapping a pinned parent tooltip', () => {
    const anchor = { left: 520, top: 340, right: 680, bottom: 368, width: 160, height: 28 }
    const pinned = { left: 480, top: 120, right: 920, bottom: 620, width: 440, height: 500 }
    const placed = placeBesideAnchorAvoiding(anchor, 380, 320, 1440, 900, [pinned])
    const overlaps =
      placed.left < pinned.right &&
      placed.left + 380 > pinned.left &&
      placed.top < pinned.bottom &&
      placed.top + 320 > pinned.top
    expect(overlaps).toBe(false)
    expect(placed.left + 380).toBeLessThanOrEqual(1432)
    expect(placed.top + 320).toBeLessThanOrEqual(892)
  })
})

describe('placeBesideAnchorAvoiding', () => {
  test('places beside a chip without overlapping a pinned parent tooltip', () => {
    const anchor = { left: 520, top: 340, right: 680, bottom: 368, width: 160, height: 28 }
    const pinned = { left: 480, top: 120, right: 920, bottom: 620, width: 440, height: 500 }
    const placed = placeBesideAnchorAvoiding(anchor, 380, 320, 1440, 900, [pinned])
    const overlaps =
      placed.left < pinned.right &&
      placed.left + 380 > pinned.left &&
      placed.top < pinned.bottom &&
      placed.top + 320 > pinned.top
    expect(overlaps).toBe(false)
    expect(placed.left + 380).toBeLessThanOrEqual(1432)
    expect(placed.top + 320).toBeLessThanOrEqual(892)
  })
})
