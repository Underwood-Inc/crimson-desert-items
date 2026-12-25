/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { StatsBlock } from '../views/components/StatsBlock.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'
import priceStyles from '../views/components/Price.module.scss'
import { allByModuleClass } from '../plugs/cssModuleTest.ts'

describe('restored Details buy/sell chips', () => {
  test('renders Price when valueCopper is set and value is empty', () => {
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
              valueCopper: 320_000,
              valueKind: 'price',
            },
          },
        ]}
      />,
    )
    expect(allByModuleClass(container, priceStyles, 'price-coin').length).toBeGreaterThan(0)
    expect(container.textContent).toMatch(/3,?200|3200/)
  })
})