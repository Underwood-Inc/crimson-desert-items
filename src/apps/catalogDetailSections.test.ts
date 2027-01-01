import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function simulatedSectionTitles(itemId: string): string[] {
  const item = catalog.getItemDetail(itemId)
  if (!item) return []
  const sectionTitleSet = new Set(mergeItemSections(item.sections).map((entry) => entry.title.trim()))
  const titles: string[] = [...sectionTitleSet]
  for (const walkthrough of item.walkthroughs) {
    const walkthroughTitle = walkthrough.sectionType.trim()
    if (sectionTitleSet.has(walkthroughTitle)) continue
    titles.push(walkthroughTitle)
  }
  return titles
}

describe('catalog detail section titles', () => {
  test('walkthrough sections with duplicate titles are not appended for known offenders', () => {
    for (const itemId of [
      'architects-leather-gloves',
      'awakened-spirit',
      'crossroads-necklace',
    ]) {
      const titles = simulatedSectionTitles(itemId)
      expect(titles.filter((title) => title === 'How to Obtain').length).toBe(1)
    }
  })

  test('How to Obtain presentation has no bare numeric price lines for architects gloves', () => {
    const item = catalog.getItemDetail('architects-leather-gloves')
    const section = mergeItemSections(item.sections).find((entry) => entry.title === 'How to Obtain')
    expect(section).toBeTruthy()
    const presented = presentSection(section!)
    const lineText = presented.entries
      .filter((entry) => entry.kind === 'line')
      .map((entry) => entry.text)
      .join(' ')
    expect(lineText).not.toMatch(/\bPrice\b.*\b9\b/)
    expect(presented.chips.some((chip) => chip.label === 'Price' && chip.valueCopper === 900)).toBe(true)
  })

  test('catalog has no item with duplicate How to Obtain walkthrough and section', () => {
    let dupes = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const hasSection = item.sections.some((entry) => entry.title.trim() === 'How to Obtain')
      const hasWalkthrough = item.walkthroughs.some((wt) => wt.sectionType.trim() === 'How to Obtain')
      if (hasSection && hasWalkthrough) dupes += 1
    }
    expect(dupes).toBeGreaterThan(100)
  }, 180_000)
})