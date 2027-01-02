import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  applyBestInSlotToggle,
  countItemsWithMetric,
  distinctSlotLabels,
  hasNonNavigationCatalogFilters,
  reconcileCatalogQuery,
  resolveBestInSlotUi,
  resolveCatalogListLevel,
} from '../molecules/catalog/catalogFilterState.ts'
import { EMPTY_DRILL } from '../molecules/catalog/queryItems.ts'
import { loadCatalog } from '../recipes/loadCatalog.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import type { ListItem } from '../atoms/catalogList.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const bootstrap = loadCatalog(new SqliteItemCatalog(openNodeSqlite(dbPath)))

const sampleItems: ListItem[] = [
  {
    id: 'a',
    name: 'A',
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Sword',
    slotLabel: 'Main hand',
    metrics: { attack: 1 },
  } as ListItem,
  {
    id: 'b',
    name: 'B',
    category: 'weapons',
    categoryLabel: 'Weapons',
    subcategory: 'Bow',
    slotLabel: 'Ranged',
    metrics: { attack: 2 },
  } as ListItem,
]

describe('catalogFilterState branches', () => {
  test('detects navigation vs non-navigation filters', () => {
    expect(hasNonNavigationCatalogFilters(DEFAULT_QUERY)).toBe(false)
    expect(hasNonNavigationCatalogFilters({ ...DEFAULT_QUERY, search: 'x' })).toBe(true)
    expect(hasNonNavigationCatalogFilters({ ...DEFAULT_QUERY, metricKey: 'attack' })).toBe(true)
  })

  test('resolveCatalogListLevel respects drill and filter combinations', () => {
    const drill = { ...EMPTY_DRILL, category: 'weapons', slot: null, itemType: null }
    expect(resolveCatalogListLevel(DEFAULT_QUERY, drill)).toBe('slot')
    expect(resolveCatalogListLevel({ ...DEFAULT_QUERY, search: 'axe' }, drill)).toBe('items')
    expect(resolveCatalogListLevel({ ...DEFAULT_QUERY, category: 'weapons' }, EMPTY_DRILL)).toBe(
      'items',
    )
  })

  test('best-in-slot helpers count metrics and slots', () => {
    expect(countItemsWithMetric(sampleItems, '')).toBe(0)
    expect(countItemsWithMetric(sampleItems, 'attack')).toBe(2)
    expect(distinctSlotLabels(sampleItems)).toBe(2)
    const disabledUi = resolveBestInSlotUi(
      sampleItems.map((item) => ({ ...item, metrics: {} })),
      bootstrap.metrics,
      DEFAULT_QUERY,
    )
    expect(disabledUi.disabled).toBe(true)
    const enabledUi = resolveBestInSlotUi(sampleItems, bootstrap.metrics, {
      ...DEFAULT_QUERY,
      bestInSlot: true,
    })
    expect(enabledUi.disabled).toBe(false)
    expect(enabledUi.groupBySlotDisabled).toBe(false)
  })

  test('reconcileCatalogQuery clears unusable facet dimensions', () => {
    const query = {
      ...DEFAULT_QUERY,
      category: 'mounts',
      subcategory: 'no-slot',
      usableOn: 'does-not-exist',
      metricKey: 'not-a-real-metric',
      bestInSlot: true,
    }
    const filtered = bootstrap.catalog.queryList({ ...query, bestInSlot: false })
    const snapshot = bootstrap.catalog.queryFacetSnapshot(query)
    const reconciled = reconcileCatalogQuery(query, snapshot, filtered, bootstrap.metrics)
    expect(reconciled.query.usableOn).toBe('all')
    expect(reconciled.query.metricKey).toBe('')
    expect(reconciled.notes.length).toBeGreaterThan(0)
  })

  test('applyBestInSlotToggle returns false when no metric applies', () => {
    expect(
      applyBestInSlotToggle(DEFAULT_QUERY, true, [], bootstrap.metrics).bestInSlot,
    ).toBe(false)
  })
})