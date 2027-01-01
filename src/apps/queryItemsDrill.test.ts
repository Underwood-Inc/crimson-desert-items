import { describe, expect, test } from 'vitest'
import type { ListItem } from '../atoms/catalogList.ts'
import {
  buildListRows,
  drillLevel,
  EMPTY_DRILL,
  scopeItems,
  summarizeGroups,
} from '../molecules/catalog/queryItems.ts'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'

const items: ListItem[] = [
  {
    id: '1',
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Sword',
    slotLabel: 'Main',
    tier: 'T1',
    rarity: 'Rare',
    metrics: {},
  } as ListItem,
  {
    id: '2',
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Sword',
    slotLabel: 'Main',
    tier: 'T1',
    rarity: null,
    metrics: {},
  } as ListItem,
  {
    id: '3',
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Bow',
    slotLabel: 'Ranged',
    tier: 'T2',
    rarity: 'Epic',
    metrics: {},
  } as ListItem,
]

describe('queryItems drill and list rows', () => {
  test('drillLevel reflects navigation depth', () => {
    expect(drillLevel(EMPTY_DRILL)).toBe('category')
    expect(
      drillLevel({ category: 'weapons', slot: null, itemType: null }),
    ).toBe('slot')
    expect(
      drillLevel({ category: 'weapons', slot: 'main', itemType: null }),
    ).toBe('itemType')
    expect(
      drillLevel({ category: 'weapons', slot: 'main', itemType: 'T1' }),
    ).toBe('items')
  })

  test('scopeItems applies drill and query filters', () => {
    const scoped = scopeItems(items, {
      category: 'weapons',
      slot: 'Sword',
      itemType: 'T1',
    })
    expect(scoped).toHaveLength(2)
    expect(scoped.every((item) => item.tier === 'T1')).toBe(true)
    const bySub = scopeItems(items, EMPTY_DRILL, {
      category: 'weapons',
      subcategory: 'Bow',
    })
    expect(bySub).toHaveLength(1)
  })

  test('buildListRows inserts slot group headers when grouping', () => {
    const flat = buildListRows(items, { ...DEFAULT_QUERY, bestInSlot: false })
    expect(flat.every((row) => row.kind === 'item')).toBe(true)
    const grouped = buildListRows(items, {
      ...DEFAULT_QUERY,
      bestInSlot: true,
      groupBySlot: true,
    })
    expect(grouped.some((row) => row.kind === 'group')).toBe(true)
    expect(grouped.filter((row) => row.kind === 'item').length).toBe(3)
  })

  test('summarizeGroups covers slot and item-type levels', () => {
    const slots = summarizeGroups(items, 'slot')
    expect(slots.length).toBeGreaterThan(1)
    const types = summarizeGroups(items, 'itemType')
    expect(types.some((group) => group.key === 'T1')).toBe(true)
  })
})