import { describe, expect, test } from 'vitest'
import { menuAlignedToTrigger, placeSelectMenu } from '../molecules/ui/placeSelectMenu.ts'

const trigger = {
  left: 420,
  top: 96,
  right: 560,
  bottom: 128,
  width: 140,
  height: 32,
}

describe('placeSelectMenu', () => {
  test('anchors the menu start edge to the trigger start edge', () => {
    const placed = placeSelectMenu({
      trigger,
      viewportWidth: 1280,
      viewportHeight: 800,
    })
    expect(placed.width).toBeGreaterThanOrEqual(240)
    expect(placed.left).toBe(trigger.left)
    expect(placed.top).toBe(trigger.bottom + 4)
    expect(menuAlignedToTrigger(trigger, placed.left)).toBe(true)
  })

  test('aligns the menu end edge when menuAlign is end', () => {
    const placed = placeSelectMenu({
      trigger,
      viewportWidth: 1280,
      viewportHeight: 800,
      menuAlign: 'end',
    })
    expect(placed.left + placed.width).toBe(trigger.right)
  })

  test('clamps inside the viewport without shifting far from the trigger', () => {
    const narrow = { ...trigger, left: 8, right: 148 }
    const placed = placeSelectMenu({
      trigger: narrow,
      viewportWidth: 400,
      viewportHeight: 800,
    })
    expect(placed.left).toBeGreaterThanOrEqual(8)
    expect(placed.left + placed.width).toBeLessThanOrEqual(392)
    expect(Math.abs(placed.left - narrow.left)).toBeLessThanOrEqual(2)
  })

  test('opens upward when space below is tight', () => {
    const low = { ...trigger, top: 700, bottom: 732, right: 560 }
    const placed = placeSelectMenu({
      trigger: low,
      viewportWidth: 1280,
      viewportHeight: 800,
    })
    expect(placed.openUp).toBe(true)
    expect(placed.top + placed.maxHeight).toBeLessThanOrEqual(low.top + 2)
  })
})