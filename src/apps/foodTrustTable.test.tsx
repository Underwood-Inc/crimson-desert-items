/** @vitest-environment jsdom */
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { FoodTrustPointsTable } from '../views/components/FoodTrustPointsTable.tsx'
import type { FoodTrustRow } from '../molecules/catalog/foodTrustPresentation.ts'

vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  },
)

vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: (options: { count: number }) => ({
    getTotalSize: () => options.count * 46,
    getVirtualItems: () => {
      if (options.count === 0) return []
      const end = Math.min(3, options.count)
      return Array.from({ length: end }, (_, index) => ({
        index,
        start: index * 46,
        end: (index + 1) * 46,
        key: index,
      }))
    },
    measureElement: () => undefined,
  }),
}))

const rows: FoodTrustRow[] = [
  { name: 'Alpha Snack', points: 10, pointsLabel: '+10' },
  { name: 'Beta Feast', points: 40, pointsLabel: '+40' },
  { name: 'Gamma Treat', points: 40, pointsLabel: '+40' },
  { name: 'Unknown', points: null, pointsLabel: 'Unknown' },
  ...Array.from({ length: 20 }, (_, index) => ({
    name: `Filler ${index}`,
    points: index,
    pointsLabel: `+${index}`,
  })),
]

afterEach(() => cleanup())

describe('FoodTrustPointsTable', () => {
  test('renders only a virtualized window of rows when the list is long', () => {
    render(
      <FoodTrustPointsTable
        rows={rows}
        assetBaseUrl="/"
        materialItemId={() => null}
        materialIcon={() => null}
      />,
    )
    const bodyRows = screen.getAllByRole('row').filter((row) => row.querySelector('td'))
    expect(bodyRows.length).toBeLessThan(rows.length)
    expect(bodyRows.length).toBeGreaterThan(0)
  })

  test('sorts by trust points high to low by default', () => {
    const shortRows = rows.slice(0, 4)
    render(
      <FoodTrustPointsTable rows={shortRows} assetBaseUrl="/" materialItemId={() => null} materialIcon={() => null} />,
    )
    const dataRows = screen.getAllByRole('row').filter((row) => row.querySelector('td'))
    expect(within(dataRows[0]!).getByText('Beta Feast')).toBeTruthy()
    expect(within(dataRows[1]!).getByText('Gamma Treat')).toBeTruthy()
  })

  test('shows header favorite callout above the search field', () => {
    render(
      <FoodTrustPointsTable
        rows={rows.slice(0, 2)}
        headerFavorite={{ name: 'Golden Apple', points: 100 }}
        assetBaseUrl="/"
        materialItemId={() => 'golden-apple'}
        materialIcon={() => null}
      />,
    )
    expect(screen.getByText('Favorite food')).toBeTruthy()
    expect(screen.getByPlaceholderText(/Search food items/i)).toBeTruthy()
  })

  test('shows header callout together with in-row favorite marker', () => {
    render(
      <FoodTrustPointsTable
        rows={[{ name: 'Lean Bird Meat', points: 10, pointsLabel: '+10', favoriteTrustPoints: 35 }]}
        headerFavorite={{ name: 'Lean Bird Meat', points: 35 }}
        assetBaseUrl="/"
        materialItemId={() => 'lean-bird-meat'}
        materialIcon={() => null}
      />,
    )
    expect(screen.getByText('Favorite food')).toBeTruthy()
    expect(screen.getByText('(Favorite +35)')).toBeTruthy()
    expect(screen.getByText('+10')).toBeTruthy()
  })

  test('shows in-row favorite marker without changing trust points column', () => {
    render(
      <FoodTrustPointsTable
        rows={[{ name: 'Hay', points: 35, pointsLabel: '+35', favoriteTrustPoints: 100 }]}
        assetBaseUrl="/"
        materialItemId={() => 'hay'}
        materialIcon={() => null}
      />,
    )
    expect(screen.getByText('Hay')).toBeTruthy()
    expect(screen.getByText('+35')).toBeTruthy()
    expect(screen.getByText('(Favorite +100)')).toBeTruthy()
  })

  test('search narrows visible rows', async () => {
    const user = userEvent.setup()
    render(
      <FoodTrustPointsTable rows={rows.slice(0, 4)} assetBaseUrl="/" materialItemId={() => null} materialIcon={() => null} />,
    )
    await user.type(screen.getByTestId('table-search-input'), 'alpha')
    expect(screen.getByText('Alpha Snack')).toBeTruthy()
    expect(screen.queryByText('Beta Feast')).toBeNull()
  })
})