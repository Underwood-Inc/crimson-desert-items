import { describe, expect, test } from 'vitest'
import {
  buildCatalogLocationHash,
  buildItemLocationHash,
  catalogParamKeysForTests,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
  snapshotFromHistoryState,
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

  test('parses route-style item hashes and catalog filter params', () => {
    expect(parseItemIdFromLocation('#/item/sorcerers-staff', '')).toBe('sorcerers-staff')
    const hash = buildCatalogLocationHash({
      query: {
        ...DEFAULT_QUERY,
        rarity: 'Rare',
        usableOn: 'Gear',
        bestInSlot: true,
        groupBySlot: false,
        metricKey: 'attack',
      },
      drill: { ...EMPTY_DRILL, category: 'weapons', slot: 'main', itemType: 'T1' },
      scrollY: 12,
      searchDraft: '',
    })
    const restored = parseCatalogRestoreFromLocation(hash)
    expect(restored?.query.rarity).toBe('Rare')
    expect(restored?.query.bestInSlot).toBe(true)
    expect(restored?.query.groupBySlot).toBe(false)
    expect(restored?.drill.itemType).toBe('T1')
  })

  test('snapshotFromHistoryState merges defaults', () => {
    const snapshot = snapshotFromHistoryState({
      catalogRestore: {
        query: { ...DEFAULT_QUERY, search: 'ore' },
        drill: EMPTY_DRILL,
        scrollY: 5,
        searchDraft: 'ore',
      },
    })
    expect(snapshot?.query.search).toBe('ore')
    expect(snapshot?.scrollY).toBe(5)
    expect(snapshotFromHistoryState(null)).toBeNull()
  })

  test('exports catalog param keys for regression tests', () => {
    expect(catalogParamKeysForTests().length).toBeGreaterThan(10)
  })
})