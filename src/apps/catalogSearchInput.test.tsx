/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useMemo, useState } from 'react'
import { SearchField } from '../views/components/SearchField.tsx'
import { DEFAULT_SEARCH_DEBOUNCE_MS } from '../views/hooks/useLocalSearchDraft.ts'

function CatalogSearchHarness({
  filterItems,
}: {
  filterItems: (search: string) => string[]
}) {
  const [committedSearch, setCommittedSearch] = useState('')
  const names = useMemo(() => filterItems(committedSearch), [committedSearch, filterItems])

  return (
    <div>
      <SearchField
        committedValue={committedSearch}
        onDebouncedChange={setCommittedSearch}
        onImmediateChange={setCommittedSearch}
        inputId="catalog-search-test"
      />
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

  test('rapid backspacing does not resurrect deleted characters from stale catalog search', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    render(<CatalogSearchHarness filterItems={filterItems} />)
    const input = screen.getByRole('textbox')

    await user.click(input)
    await user.type(input, 'shield')
    await act(async () => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS + 5)
    })
    await waitFor(() => {
      expect(screen.getByTestId('committed')).toHaveTextContent('shield')
    })
    expect(input).toHaveValue('shield')

    await user.keyboard('{Backspace>3}')
    expect(input).toHaveValue('shi')

    await act(async () => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS + 5)
    })

    expect(input).toHaveValue('shi')
    expect(screen.getByTestId('committed')).toHaveTextContent('shi')
    await waitFor(() => {
      expect(screen.getByTestId('result-names')).toHaveTextContent('Wooden Shield|Steel Shield')
    })
  })

  test('recent search menu supports pick, remove, and clear', async () => {
    const user = userEvent.setup()
    const onPickRecent = vi.fn()
    const onRemoveRecent = vi.fn()
    const onClearRecent = vi.fn()

    render(
      <SearchField
        committedValue=""
        onDebouncedChange={() => {}}
        onImmediateChange={() => {}}
        recentSearches={['alpha-query', 'beta-query']}
        onPickRecent={onPickRecent}
        onRemoveRecent={onRemoveRecent}
        onClearRecent={onClearRecent}
      />,
    )

    const input = screen.getByRole('textbox')
    await user.click(input)
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await user.click(screen.getByRole('option', { name: 'alpha-query' }))
    expect(onPickRecent).toHaveBeenCalledWith('alpha-query')

    await user.click(input)
    await user.click(screen.getByRole('button', { name: 'Clear recent searches' }))
    expect(onClearRecent).toHaveBeenCalled()

    await user.click(input)
    await user.click(screen.getByRole('button', { name: 'Remove recent search: beta-query' }))
    expect(onRemoveRecent).toHaveBeenCalledWith('beta-query')
  })

  test('resets local draft when committed value changes from outside', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })

    function Harness() {
      const [committed, setCommitted] = useState('')
      const [syncToken, setSyncToken] = useState(0)
      return (
        <div>
          <SearchField
            committedValue={committed}
            onDebouncedChange={setCommitted}
            onImmediateChange={setCommitted}
            syncToken={syncToken}
          />
          <button
            type="button"
            onClick={() => {
              setCommitted('')
              setSyncToken((token) => token + 1)
            }}
          >
            Clear filters
          </button>
        </div>
      )
    }

    render(<Harness />)
    const input = screen.getByRole('textbox')
    await user.type(input, 'sword')
    expect(input).toHaveValue('sword')
    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(input).toHaveValue('')
  })
})