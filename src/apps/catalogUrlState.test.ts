import { describe, expect, test } from 'vitest'
import {
  buildCatalogLocationHash,
  buildItemLocationHash,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
} from '../molecules/catalog/catalogUrlState.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'

describe('catalogUrlState', () => {
  test('round-trips item deep links in the hash', () => {
    expect(buildItemLocationHash('sorcerers-staff')).toBe('#item=sorcerers-staff')
    expect(parseItemIdFromLocation('#item=sorcerers-staff', '')).toBe('sorcerers-staff')
    expect(parseItemIdFromLocation('', '?item=sorcerers-staff')).toBe('sorcerers-staff')
  })

  test('encodes catalog filters and scroll position for back navigation', () => {
    const hash = buildCatalogLocationHash({
      query: { ...DEFAULT_QUERY, search: 'staff', category: 'weapons' },
      drill: { ...EMPTY_DRILL, category: 'weapons', slot: 'main' },
      scrollY: 420,
      searchDraft: 'staff',
    })
    const restored = parseCatalogRestoreFromLocation(hash)
    expect(restored?.query.search).toBe('staff')
    expect(restored?.query.category).toBe('weapons')
    expect(restored?.drill.slot).toBe('main')
    expect(restored?.scrollY).toBe(420)
  })
})