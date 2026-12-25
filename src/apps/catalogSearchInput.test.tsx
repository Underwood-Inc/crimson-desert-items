/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMemo, useState } from 'react'
import { SearchField } from '../views/components/SearchField.tsx'
import {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  useDebouncedState,
} from '../views/hooks/useDebouncedState.ts'

function CatalogSearchHarness({
  filterItems,
}: {
  filterItems: (search: string) => string[]
}) {
  const [searchDraft, committedSearch, setSearch] = useDebouncedState('', DEFAULT_SEARCH_DEBOUNCE_MS)
  const names = useMemo(() => filterItems(committedSearch), [committedSearch, filterItems])

  return (
    <div>
      <SearchField value={searchDraft} onChange={setSearch} inputId="catalog-search-test" />
      <output data-testid="result-names">{names.join('|')}</output>
      <output data-testid="committed">{committedSearch}</output>
    </div>
  )
}

describe('catalog search input', () => {
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  const items = ['Magic Scythe', 'Iron Sword', 'Wooden Shield', 'Steel Shield']

  const filterItems = (search: string) => {
    const needle = search.trim().toLowerCase()
    if (!needle) return items
    return items.filter((name) => name.toLowerCase().includes(needle))
  }

  test('keeps typed characters in the input before debounced catalog query runs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<CatalogSearchHarness filterItems={filterItems} />)

    const input = screen.getByRole('textbox')
    await user.click(input)
    await user.type(input, 'magic scythe')

    expect(input).toHaveValue('magic scythe')
    expect(screen.getByTestId('committed')).toHaveTextContent('')

    await act(async () => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS + 5)
    })

    expect(screen.getByTestId('committed')).toHaveTextContent('magic scythe')
    await waitFor(() => {
      expect(screen.getByTestId('result-names')).toHaveTextContent('Magic Scythe')
    })
  })

  test('does not shrink the draft when catalog results refresh', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<CatalogSearchHarness filterItems={filterItems} />)
    const input = screen.getByRole('textbox')

    await user.click(input)
    await user.type(input, 'sword')
    expect(input).toHaveValue('sword')

    await act(async () => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS + 5)
    })
    await waitFor(() => {
      expect(screen.getByTestId('result-names')).toHaveTextContent('Iron Sword')
    })
    expect(input).toHaveValue('sword')
  })

  test('rapid keystrokes keep every character in the draft', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<CatalogSearchHarness filterItems={filterItems} />)
    const input = screen.getByRole('textbox')

    await user.click(input)
    let expected = ''
    for (const char of 'shield') {
      expected += char
      await user.type(input, char, { delay: 25 })
      expect(input).toHaveValue(expected)
    }
  })
})