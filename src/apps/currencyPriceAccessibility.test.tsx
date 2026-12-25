/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { MetricPrice, Price } from '../views/components/Price.tsx'
import { DetailTooltipHost } from '../views/tooltip/DetailTooltipHost.tsx'
import { StatsBlock } from '../views/components/StatsBlock.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import { currencyTooltipId, parseTooltipTargetId } from '../atoms/tooltipTarget.ts'
import priceStyles from '../views/components/Price.module.scss'
import statsStyles from '../views/components/StatsBlock.module.scss'
import { allByModuleClass, byModuleClass } from '../plugs/cssModuleTest.ts'

describe('currency tooltip ids with price context', () => {
  test('encodes silver price copper in tooltip id', () => {
    expect(currencyTooltipId('silver', 1510)).toBe('cur:silver:1510')
    expect(parseTooltipTargetId('cur:silver:1510').priceCopper).toBe(1510)
  })

  test('generic silver and copper ids omit price copper', () => {
    expect(currencyTooltipId('silver')).toBe('cur:silver')
    expect(currencyTooltipId('copper', 99)).toBe('cur:copper')
  })
})

describe('Price screen reader unit text', () => {
  test('includes sr-only silver after silver amounts', () => {
    const { container } = render(<Price copper={1510} assetBaseUrl="/" />)
    const sr = container.querySelector('.sr-only')
    expect(sr?.textContent).toBe(' silver')
    expect(container.textContent).toMatch(/15\.1\s*silver/)
    expect(container.textContent).not.toMatch(/silver.*silver/i)
  })

  test('includes sr-only copper for sub-silver amounts', () => {
    const { container } = render(<Price copper={1} assetBaseUrl="/" />)
    expect(container.querySelector('.sr-only')?.textContent).toBe(' copper')
    expect(container.textContent).toMatch(/1\s*copper/)
  })

  test('coin trigger does not repeat unit in accessible name', () => {
    const { container } = render(
      <DetailTooltipHost
        loadDetail={() => null}
        renderDetail={() => null}
        loadingText="Loading"
        pinLabel="Pin"
        unpinLabel="Unpin"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit"
      >
        <Price copper={1510} assetBaseUrl="/" />
      </DetailTooltipHost>,
    )
    const trigger = byModuleClass(container, priceStyles, 'price-coin-tip')
    expect(trigger?.getAttribute('aria-label')).toBe(CATALOG_COPY.currencyDetails)
    expect(byModuleClass(container, priceStyles, 'price-coin')?.querySelector('img')?.getAttribute('alt')).toBe('')
  })

  test('Buy and Sell chips include silver in text content', () => {
    const { container } = render(
      <StatsBlock
        assetBaseUrl="/"
        chips={[]}
        lines={[]}
        entries={[
          {
            kind: 'chip',
            chip: {
              label: CATALOG_COPY.buyPrice,
              value: '',
              valueCopper: 1510,
              valueKind: 'price',
            },
          },
          {
            kind: 'chip',
            chip: {
              label: CATALOG_COPY.sellPrice,
              value: '',
              valueCopper: 8000,
              valueKind: 'price',
            },
          },
        ]}
      />,
    )
    const prices = allByModuleClass(container, priceStyles, 'price')
    const combined = prices.map((node) => node.textContent?.replace(/\s+/g, ' ').trim()).join(' ')
    expect(combined).toMatch(/15\.1 silver/)
    expect(combined).toMatch(/80 silver/)
    expect(allByModuleClass(container, statsStyles, 'refine-stat-chip').length).toBeGreaterThan(0)
  })

  test('MetricPrice silver amounts include unit in text content', () => {
    const { container } = render(<MetricPrice value={1510} unit="silver" assetBaseUrl="/" />)
    expect(container.textContent).toMatch(/15\.1\s*silver/)
  })
})