import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import {
  effectLineHasDuplicateCategorySuffix,
  formatIntegerForDisplay,
  formatSkillCooldownStored,
  formatUserFacingCopy,
  humanizeCraftStationLabel,
  humanizeMerchantStoreName,
  humanizeSkillCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
  humanizeVendorSellerToken,
  looksLikeInternalMetricKey,
  peelMerchantStoreRequirement,
  presentationCopyHasQualityIssue,
  splitCamelCaseWords,
} from '../molecules/catalog/presentationCopy.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('presentation copy catalog sweep', () => {
  test('polishes stored section tokens from sqlite items', () => {
    let tokens = 0
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of mergeItemSections(item.sections)) {
        for (const raw of [...section.lines, ...section.lineTokens.map((t) => String(t ?? ''))]) {
          const text = raw.trim()
          if (!text) continue
          formatUserFacingCopy(text)
          humanizeStoredStatLabel(text)
          humanizeVendorDisplayToken(text)
          humanizeVendorSellerToken(text)
          humanizeCraftStationLabel(text)
          humanizeMerchantStoreName(text)
          peelMerchantStoreRequirement(text)
          humanizeSkillCopy(text)
          formatSkillCooldownStored(text)
          splitCamelCaseWords(text)
          looksLikeInternalMetricKey(text)
          effectLineHasDuplicateCategorySuffix(text)
          presentationCopyHasQualityIssue(text)
          if (/^\d+$/.test(text)) formatIntegerForDisplay(Number(text))
          tokens += 1
        }
      }
      for (const line of item.vendorLines) {
        formatUserFacingCopy(line)
        humanizeMerchantStoreName(line)
      }
    }
    expect(tokens).toBeGreaterThan(50_000)
  }, 180_000)
})