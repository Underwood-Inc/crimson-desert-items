import { describe, expect, test } from 'vitest'
import { fitColumnsToContainer } from '../molecules/ui/columnResize.ts'
import { foodTrustTableSpecs } from '../molecules/ui/tableColumnPresets.ts'

describe('fitColumnsToContainer', () => {
  const specs = foodTrustTableSpecs()

  test('grow column absorbs extra width on wide containers', () => {
    const stored = [280, 112]
    const fitted = fitColumnsToContainer(600, specs, stored)
    expect(fitted[0]! + fitted[1]!).toBe(600)
    expect(fitted[1]).toBe(112)
    expect(fitted[0]).toBe(488)
  })

  test('fixed points column stays visible on 360px containers', () => {
    const stored = [280, 112]
    const fitted = fitColumnsToContainer(360, specs, stored)
    expect(fitted[1]).toBeGreaterThanOrEqual(112)
    expect(fitted[0]! + fitted[1]!).toBeLessThanOrEqual(360)
    expect(fitted[0]).toBeGreaterThanOrEqual(96)
  })
})