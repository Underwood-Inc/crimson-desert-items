import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  addAlternative,
  addChip,
  chipSignature,
  draftFor,
  extraCovered,
  isRefinementSection,
  perkStat,
  presentLevel,
  rememberMaterialSet,
  setSignature,
  statTextCovered,
} from '../molecules/catalog/refinementHelpers.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))
const labels = catalog.listMetrics().map((metric) => metric.label)

describe('refinementHelpers sqlite branches', () => {
  test('perkStat and coverage helpers handle loose perk-shaped stat lines', () => {
    expect(perkStat('Attack +12', labels)?.value).toBe('+12')
    const draft = draftFor(new Map(), 2)
    addChip(draft, { quantity: '2×', name: 'Iron Ore', icon: null })
    addAlternative(draft, {
      label: '+2 alt',
      chips: [{ quantity: '1×', name: 'Wood', icon: null }],
      stored: ['+2 alt'],
    })
    rememberMaterialSet(draft, draft.materials, '+2')
    expect(setSignature(draft.materials)).toBe(chipSignature(draft.materials[0]!))
    const levelView = presentLevel(
      {
        level: 2,
        label: '+2',
        reachedFrom: '+1',
        stats: [{ label: 'Attack', value: '+12', stored: ['Attack +12'] }],
        materials: draft.materials,
        alternatives: draft.alternatives,
        materialSets: draft.materialSets,
        price: null,
        priceSilver: null,
        priceLabel: null,
        extra: ['leftover note'],
        statText: ['Attack +12'],
        materialText: ['2× Iron Ore'],
        storedLevels: ['2'],
        notes: [],
      },
      labels,
      () => null,
    )
    expect(extraCovered('leftover note', levelView, labels)).toBe(false)
    expect(statTextCovered('Attack +12', levelView.stats, labels)).toBe(true)
  })

  test('buildRefinementView covers gauge, single, and section-backed tables', () => {
    let gauge = 0
    let single = 0
    let sectionBacked = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      if (!item.refinement.length && !item.sections.some(isRefinementSection)) continue
      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      if (view.kind === 'gauge') gauge += 1
      if (view.kind === 'single') single += 1
      if (item.sections.some(isRefinementSection)) sectionBacked += 1
      for (const level of view.levels) {
        for (const text of level.extra) {
          extraCovered(String(text), level, labels)
        }
      }
    }

    expect(gauge).toBeGreaterThan(80)
    expect(single).toBeGreaterThan(10)
    expect(sectionBacked).toBeGreaterThan(200)
  }, 180_000)
})