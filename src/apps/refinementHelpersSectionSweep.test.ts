import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import {
  chipsFromTokens,
  isRefinementSection,
  levelNumber,
  parseLooseMaterials,
  parseStatText,
  splitMaterials,
  statsFromLooseTokens,
  statsFromTokens,
  tokensForLevel,
} from '../molecules/catalog/refinementHelpers.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const statLabels = catalog.listMetrics().map((metric) => metric.label)

describe('refinement helpers section sweep', () => {
  test('parses refinement section tokens from sqlite tables', () => {
    let sections = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of item.sections) {
        if (!isRefinementSection(section)) continue
        const tokens = section.lineTokens.map((entry) => String(entry ?? ''))
        const levelLabels = new Set(
          section.tables.flatMap((table) =>
            table.rows
              .map((tableRow) => String(tableRow.cells[0] ?? ''))
              .filter((label) => levelNumber(label) != null),
          ),
        )
        for (const level of levelLabels) {
          const levelValue = levelNumber(level)
          if (levelValue == null) continue
          const slice = tokensForLevel(tokens, levelValue, [level], levelLabels)
          chipsFromTokens(slice)
          statsFromTokens(slice, statLabels)
          statsFromLooseTokens(slice, statLabels)
        }
        for (const line of section.lines) {
          parseLooseMaterials(line)
          parseStatText(line, statLabels)
          splitMaterials(line)
        }
        for (const table of section.tables) {
          for (const tableRow of table.rows) {
            for (const cell of tableRow.cells) {
              const text = String(cell ?? '')
              if (text) splitMaterials(text)
            }
          }
        }
        sections += 1
      }
    }
    expect(sections).toBeGreaterThan(200)
  }, 180_000)
})