/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { curveLayout } from '../views/components/RefinementSparkline.tsx'

describe('RefinementSparkline curveLayout', () => {
  test('maps endpoints inside horizontal inset for varying widths', () => {
    const values = [1, 2, 3, 4, 5]
    for (const width of [48, 120, 320, 860]) {
      const layout = curveLayout(values, width, 30)
      expect(layout[0]!.x).toBe(10)
      expect(layout.at(-1)!.x).toBe(width - 10)
      expect(layout.every((point) => point.y >= 4 && point.y <= 26)).toBe(true)
    }
  })
})