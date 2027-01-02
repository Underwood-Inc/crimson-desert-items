import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('item_walkthroughs dedup policy', () => {
  test('walkthrough section types duplicate merged section titles on the same items', () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const sectionTitles = new Set(mergeItemSections(item.sections).map((entry) => entry.title.trim()))
      for (const walkthrough of item.walkthroughs) {
        const wtTitle = walkthrough.sectionType.trim()
        if (sectionTitles.has(wtTitle)) offenders.push(`${row.id}: ${wtTitle}`)
      }
    }
    expect(offenders.length).toBeGreaterThan(0)
  }, 180_000)
})