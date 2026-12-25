/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { RichTooltipDetail } from '../views/containers/RichTooltipDetail.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const emptyContext = {
  assetBaseUrl: '/',
  scrapedVendorQuotes: [],
  sellerReadableShops: [],
  vendorShopAliases: [],
}

describe('silver rich tooltip raw copper', () => {
  test('shows raw copper value and omits conversion copy', () => {
    const { container } = render(
      <RichTooltipDetail
        presentation="currency"
        item={null}
        currencyUnit="silver"
        priceCopper={1510}
        categoryImageUrl={null}
        {...emptyContext}
      />,
    )

    const text = container.textContent ?? ''
    expect(text).toContain('1510')
    expect(text).toMatch(/1510\s*copper/)
    expect(text).not.toContain('100 copper = 1 silver')
    expect(text).not.toMatch(/\b100\b.*=.*\b1\b/)
    expect(container.querySelector('h3')?.textContent).toBe(CATALOG_COPY.currencyRawCopper)
  })

  test('silver tooltip without price context has no conversion row', () => {
    const { container } = render(
      <RichTooltipDetail
        presentation="currency"
        item={null}
        currencyUnit="silver"
        categoryImageUrl={null}
        {...emptyContext}
      />,
    )
    const text = container.textContent ?? ''
    expect(text).not.toContain(CATALOG_COPY.currencyConversionRule)
    expect(text).not.toContain('100 copper = 1 silver')
    expect(text).not.toContain(CATALOG_COPY.currencyConversion)
  })
})