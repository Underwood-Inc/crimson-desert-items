import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'
import {
  buildLevelPaths,
  chipMultisetSignature,
} from '../molecules/catalog/refinementPathPresentation.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metrics = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

const pathCopy = {
  materialsPath: CATALOG_COPY.refinementMaterialsPath,
  duplicateGearPath: CATALOG_COPY.refinementDuplicateGearPath,
  alternativePath: CATALOG_COPY.refinementAlternativePath,
  refinementStep: CATALOG_COPY.refinementStepLabel,
}

describe('refinement path presentation', () => {
  test('Sorcerer’s Staff duplicate-gear options dedupe equivalent chip counts', () => {
    const item = catalog.getItemDetail('sorcerers-staff')
    if (!item) throw new Error('missing sorcerers-staff')
    const model = buildRefinementView(item, metrics, (name) => catalog.iconForName(name))
    const plus1 = model.levels.find((level) => level.level === 1)
    expect(plus1).toBeTruthy()
    const paths = buildLevelPaths(plus1!, pathCopy)
    expect(paths.duplicateGearOptions.length).toBe(1)
    expect(paths.duplicateGearOptions[0]?.title).toBe(CATALOG_COPY.refinementDuplicateGearPath)
    expect(chipMultisetSignature(paths.duplicateGearOptions[0]!.chips)).toContain('sorcerer')
  })

  test('groups +1 → +2 with readable step labels', () => {
    const item = catalog.getItemDetail('sorcerers-staff')
    if (!item) throw new Error('missing sorcerers-staff')
    const model = buildRefinementView(item, metrics, (name) => catalog.iconForName(name))
    const plus2 = model.levels.find((level) => level.level === 2)
    const paths = buildLevelPaths(plus2!, pathCopy)
    expect(paths.stepLabel).toMatch(/\+1.*\+2/)
  })
})