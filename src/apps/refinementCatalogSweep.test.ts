import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  buildRefinementView,
} from '../molecules/catalog/refinementView.ts'
import {
  extraCovered,
  isRefinementSection,
  materialTextCovered,
  statTextCovered,
} from '../molecules/catalog/refinementHelpers.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))
const statLabels = [
  ...new Set([
    ...catalog.listMetrics().map((metric) => metric.label),
    'Attack',
    'Attack Speed',
    'Critical Rate',
    'Defense',
    'Guard Rate',
    'Movement Speed',
    'Ice Resistance',
    'Stamina Cost',
    'Stamina Regen',
    'Stamina Siphon',
  ]),
]

describe('refinement catalog sweep', () => {
  test('builds refinement views and coverage helpers for catalog items', () => {
    let built = 0
    let refinementSections = 0
    let gaugeKinds = 0
    let singleKinds = 0

    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      if (item.refinement.length < 1 && !item.sections.some(isRefinementSection)) continue

      const view = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
      if (view.levels.length > 0) {
        built += 1
        if (view.kind === 'gauge') gaugeKinds += 1
        if (view.kind === 'single') singleKinds += 1
      }

      for (const level of view.levels) {
        for (const text of level.statText) {
          statTextCovered(text, level.stats, statLabels)
        }
        for (const text of level.materialText) {
          materialTextCovered(text, level)
        }
        for (const text of level.extra) {
          extraCovered(String(text), level, statLabels)
        }
        for (const note of view.leftoverNotes ?? []) {
          if (note.text) extraCovered(note.text, level, statLabels)
        }
      }

      for (const section of item.sections) {
        if (isRefinementSection(section)) refinementSections += 1
      }
    }

    expect(built).toBeGreaterThan(400)
    expect(refinementSections).toBeGreaterThan(200)
    expect(gaugeKinds).toBeGreaterThan(100)
    expect(singleKinds).toBeGreaterThan(0)
  }, 180_000)
})