import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import {
  catalog,
  priceContextFor,
  shownText,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view present sweep', () => {
  test('presents every merged section type in a large catalog sample', () => {
    const titles = new Set<string>()
    let presented = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        const view = presentSection(section, priceContextFor(row.id))
        shownText(view)
        titles.add(section.title)
        presented += 1
        if (presented >= 1200) break
      }
      if (presented >= 1200) break
    }
    expect(titles.size).toBeGreaterThan(15)
    expect(presented).toBeGreaterThan(800)
  }, 180_000)
})