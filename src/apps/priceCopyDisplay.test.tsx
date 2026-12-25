/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { MetricPrice, Price, PriceCopy } from '../views/components/Price.tsx'
import { ThumbLabel } from '../views/components/ThumbLabel.tsx'
import priceStyles from '../views/components/Price.module.scss'
import { allByModuleClass } from '../plugs/cssModuleTest.ts'

describe('coin icons only on currency amounts', () => {
  test('ThumbLabel item name with Silver renders no coin', () => {
    const { container } = render(
      <ThumbLabel text="Engraved Silver Necklace" assetBaseUrl="/" imageUrl={null} />,
    )
    expect(container.textContent).toContain('Engraved Silver Necklace')
    expect(allByModuleClass(container, priceStyles, 'price-coin')).toHaveLength(0)
  })

  test('PriceCopy decorates curated currency copy only', () => {
    const { container: rules } = render(
      <PriceCopy text="Lower of copper vendor price and craft cost" assetBaseUrl="/" />,
    )
    expect(allByModuleClass(rules, priceStyles, 'price-coin').length).toBeGreaterThan(0)
    expect(rules.textContent).toContain('vendor price and craft cost')
    expect(rules.textContent).toMatch(/Lower of\s+vendor/)

    const { container: label } = render(<PriceCopy text="Silver Gain Bonus" assetBaseUrl="/" />)
    expect(allByModuleClass(label, priceStyles, 'price-coin')).toHaveLength(0)
    expect(label.textContent).toBe('Silver Gain Bonus')
  })

  test('Price still shows coin before amount', () => {
    const { container } = render(<Price copper={8000} assetBaseUrl="/" />)
    expect(allByModuleClass(container, priceStyles, 'price-coin')).toHaveLength(1)
    expect(container.textContent).toContain('80')
  })

  test('MetricPrice silver unit still shows coin', () => {
    const { container } = render(<MetricPrice value={8000} unit="silver" assetBaseUrl="/" />)
    expect(allByModuleClass(container, priceStyles, 'price-coin')).toHaveLength(1)
    expect(container.textContent).toContain('80')
  })

  test('MetricPrice renders Crossroads Necklace silver price range without comma separators', () => {
    const { container: base } = render(<MetricPrice value={8000} unit="silver" assetBaseUrl="/" />)
    const { container: max } = render(<MetricPrice value={49103} unit="silver" assetBaseUrl="/" />)
    expect(allByModuleClass(base, priceStyles, 'price-coin')).toHaveLength(1)
    expect(allByModuleClass(max, priceStyles, 'price-coin')).toHaveLength(1)
    expect(base.textContent).toContain('80')
    expect(max.textContent).toMatch(/491\.03|4910/)
  })
})