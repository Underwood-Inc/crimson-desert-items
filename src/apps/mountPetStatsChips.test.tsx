/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { StatsBlock } from '../views/components/StatsBlock.tsx'
import itemStatStyles from '../views/components/ItemStatsDisplay.module.scss'
import priceStyles from '../views/components/Price.module.scss'
import { allByModuleClass } from '../plugs/cssModuleTest.ts'

describe('mount stat StatsBlock rendering', () => {
  test('does not render coins for mount stat chips marked as text', () => {
    const { container } = render(
      <StatsBlock
        assetBaseUrl="/"
        chips={[
          { label: 'Health', value: '200', valueKind: 'text' },
          { label: 'Stamina', value: '200', valueKind: 'text' },
          { label: 'Attack', value: '100', valueKind: 'text' },
          { label: 'Movement Speed', value: '1', valueKind: 'text' },
        ]}
        lines={[]}
      />,
    )
    expect(allByModuleClass(container, priceStyles, 'price-coin')).toHaveLength(0)
    expect(allByModuleClass(container, itemStatStyles, 'item-stat-row').length).toBeGreaterThan(0)
    expect(container.textContent).toContain('200')
    expect(container.textContent).toContain('Movement Speed')
  })
})