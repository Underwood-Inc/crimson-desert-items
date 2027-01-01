/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { SearchHighlightProvider } from '../views/search/SearchHighlightContext.tsx'
import { ThumbLabel } from '../views/components/ThumbLabel.tsx'
import { buildAtFacets } from '../molecules/search/atSuggestions.ts'

const facets = buildAtFacets({
  categories: ['weapons'],
  subcategories: ['sword'],
  metrics: [],
  rarities: [],
  tiers: [],
  characters: [],
})

describe('ThumbLabel search highlight scope', () => {
  test('plain text by default; marks when highlightSearch is set', () => {
    render(
      <SearchHighlightProvider search="s" facets={facets}>
        <ThumbLabel text="All categories" />
        <ThumbLabel text="Iron Sword" highlightSearch />
      </SearchHighlightProvider>,
    )
    expect(screen.getByText('All categories').tagName).toBe('SPAN')
    expect(document.querySelectorAll('mark').length).toBeGreaterThan(0)
    expect(screen.queryByText('All categories')?.closest('mark')).toBeNull()
  })
})