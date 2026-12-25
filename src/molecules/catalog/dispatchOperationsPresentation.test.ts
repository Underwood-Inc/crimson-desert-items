import { describe, expect, test } from 'vitest'
import { mergeItemSections } from './sectionMerge.ts'
import { parseDispatchOperationTokens, presentDispatchOperationsSection } from './dispatchOperationsPresentation.ts'
import { structuredListEntryCount } from './compactListPresentation.ts'
import { SqliteItemCatalog } from '../../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../../plugs/sqlite/nodeSqlite.ts'

describe('dispatch operations presentation', () => {
  test('iron ore declares 8 operations with structured cards in source data', () => {
    const catalog = new SqliteItemCatalog(openNodeSqlite('./public/data/crimson-desert-items.sqlite'))
    const item = catalog.getItemDetail('iron-ore')
    const section = mergeItemSections(item.sections).find((entry) => /Dispatch/i.test(entry.title))
    expect(section).toBeDefined()

    const parsed = parseDispatchOperationTokens(section!.lineTokens)
    expect(parsed.declaredOperationCount).toBe(8)
    expect(parsed.operations.length).toBeGreaterThanOrEqual(4)
    expect(parsed.operations[0]?.chanceLabel).toMatch(/chance/i)
    expect(parsed.operations[0]?.costs.length).toBeGreaterThan(0)

    const presented = presentDispatchOperationsSection(section!.lineTokens)
    expect(structuredListEntryCount(presented)).toBe(8)
    expect(presented.storedLines.some((line) => /Show \d+ more/i.test(line))).toBe(false)
  })
})