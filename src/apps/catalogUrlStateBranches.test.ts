import { describe, expect, test } from 'vitest'
import {
  buildCatalogLocationHash,
  parseCatalogRestoreFromLocation,
  parseItemIdFromLocation,
} from '../molecules/catalog/catalogUrlState.ts'
import { DEFAULT_QUERY, EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'

describe('catalogUrlState param branches', () => {
  test('round-trips every catalog filter param in the hash', () => {
    const hash = buildCatalogLocationHash({
      query: {
        ...DEFAULT_QUERY,
        search: 'axe staff',
        category: 'weapons',
        subcategory: 'Two-Handed Weapons',
        rarity: 'Legendary',
        usableOn: 'Gear',
        character: 'Kliff',
        dlc: 'dlc',
        quest: 'quest',
        acquisitionStatus: 'specific_source',
        metricKey: 'attack',
        valueSource: 'base',
        sortKey: 'attack',
        sortDirection: 'desc',
        bestInSlot: true,
        groupBySlot: false,
      },
      drill: { category: 'weapons', slot: 'main', itemType: 'T5' },
      scrollY: 880,
      searchDraft: 'axe',
    })
    const restored = parseCatalogRestoreFromLocation(hash)
    expect(restored).not.toBeNull()
    expect(restored?.query.search).toBe('axe staff')
    expect(restored?.query.subcategory).toBe('main')
    expect(restored?.query.acquisitionStatus).toBe('specific_source')
    expect(restored?.query.valueSource).toBe('base')
    expect(restored?.query.bestInSlot).toBe(true)
    expect(restored?.query.groupBySlot).toBe(false)
    expect(restored?.drill.itemType).toBe('T5')
    expect(restored?.scrollY).toBe(880)
  })

  test('parses item deep links from hash and search params', () => {
    expect(parseItemIdFromLocation('#item=bekker-axe', '')).toBe('bekker-axe')
    expect(parseItemIdFromLocation('#/item/mount-bear', '')).toBe('mount-bear')
    expect(parseItemIdFromLocation('', '?item=sorcerers-staff')).toBe('sorcerers-staff')
    expect(parseCatalogRestoreFromLocation('#catalog')).toBeNull()
    expect(buildCatalogLocationHash({
      query: DEFAULT_QUERY,
      drill: EMPTY_DRILL,
      scrollY: 0,
      searchDraft: '',
    })).toBe('')
  })
})