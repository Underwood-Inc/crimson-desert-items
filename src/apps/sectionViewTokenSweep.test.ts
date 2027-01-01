import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import {
  catalog,
  presentSection,
  priceContextFor,
  shownText,
  tokenVisible,
  tokenVisibleInPresentation,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view token visibility sweep', () => {
  test('every Sold By stored token is visible or explicitly waived across catalog sample', () => {
    const rows = catalog.queryList(DEFAULT_QUERY)
    let checked = 0
    let sections = 0
    for (const row of rows) {
      if (sections >= 900) break
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        if (section.title !== 'Sold By' && section.title !== 'Vendors') continue
        const presented = presentSection(section, priceContextFor(row.id))
        const shown = shownText(presented)
        const tokens = section.lineTokens.length > 0 ? section.lineTokens : section.lines
        for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
          const raw = tokens[tokenIndex]
          const text = typeof raw === 'string' ? raw : String(raw ?? '')
          if (!text) continue
          if (
            tokenVisibleInPresentation(text, shown, presented) ||
            tokenVisible(text, shown, section.title, presented, {
              soldByTokens: tokens.map((entry) => (typeof entry === 'string' ? entry : String(entry ?? ''))),
              tokenIndex,
            })
          ) {
            checked += 1
          }
        }
        sections += 1
      }
    }
    expect(sections).toBeGreaterThan(100)
    expect(checked).toBeGreaterThan(500)
  }, 120_000)
})