/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { buildPresentedValue } from '../molecules/item/statPresentation.ts'
import { ItemStatValue } from '../views/components/ItemStatsDisplay.tsx'
import { Price } from '../views/components/Price.tsx'
import priceStyles from '../views/components/Price.module.scss'
import { allByModuleClass } from '../plugs/cssModuleTest.ts'

function visibleText(root: ParentNode): string {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll('.sr-only').forEach((node) => node.remove())
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
}

describe('currency deltas in stat UI', () => {
  test('buildPresentedValue stores copper delta for silver metrics', () => {
    const value = buildPresentedValue(2212, 33596, 'silver')
    expect(value.deltaNumeric).toBe(31384)
    expect(value.deltaText).toMatch(/silver/)
  })

  test('Price sign=auto shows coin and amount without visible unit words', () => {
    const { container } = render(<Price copper={31384} assetBaseUrl="/" sign="auto" />)
    expect(allByModuleClass(container, priceStyles, 'price-coin').length).toBeGreaterThan(0)
    expect(visibleText(container)).toMatch(/\+313\.84/)
    expect(visibleText(container)).not.toMatch(/\bsilver\b/i)
    expect(visibleText(container)).not.toMatch(/\bcopper\b/i)
    expect(container.querySelector('.sr-only')?.textContent).toMatch(/silver/)
  })

  test('ItemStatValue silver range delta uses coin icon, not unit words', () => {
    const value = buildPresentedValue(2212, 33596, 'silver')
    const { container } = render(<ItemStatValue value={value} assetBaseUrl="/" />)
    expect(allByModuleClass(container, priceStyles, 'price-coin').length).toBeGreaterThanOrEqual(2)
    expect(visibleText(container)).not.toMatch(/\bsilver\b/i)
    expect(visibleText(container)).not.toMatch(/,\d{3}/)
    expect(visibleText(container)).toMatch(/22\.12/)
    expect(visibleText(container)).toMatch(/335\.96/)
    expect(visibleText(container)).toMatch(/\+313\.84/)
  })
})