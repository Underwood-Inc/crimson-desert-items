import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { currencyTooltipId, materialTooltipId, parseTooltipTargetId } from '../atoms/tooltipTarget.ts'
import { loadTooltipDetail } from '../recipes/loadTooltipDetail.ts'
import { buildRichTooltipSections } from '../molecules/catalog/richTooltipSections.tsx'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('tooltip target ids', () => {
  test('parses catalog, material, and currency ids', () => {
    expect(parseTooltipTargetId('bekker-axe')).toEqual({
      itemId: 'bekker-axe',
      presentation: 'catalog',
    })
    expect(parseTooltipTargetId(materialTooltipId('small-bone'))).toEqual({
      itemId: 'small-bone',
      presentation: 'material',
    })
    expect(parseTooltipTargetId(currencyTooltipId('silver'))).toEqual({
      itemId: '',
      presentation: 'currency',
      currencyUnit: 'silver',
    })
    expect(parseTooltipTargetId(currencyTooltipId('silver', 1510))).toEqual({
      itemId: '',
      presentation: 'currency',
      currencyUnit: 'silver',
      priceCopper: 1510,
    })
  })
})

describe('itemIdForMaterialName', () => {
  test('resolves refinement material names to catalog ids', () => {
    expect(catalog.itemIdForMaterialName('Small Bone')).toBe('small-bone')
    expect(catalog.itemIdForMaterialName('Rough Bamboo Stalk')).toBe('rough-bamboo-stalk')
  })
})

describe('copper currency sections', () => {
  test('stored copper item sections exclude generic conversion rule text', () => {
    const item = catalog.getItemDetail('copper')!
    const sections = buildRichTooltipSections(item, {
      assetBaseUrl: '/',
      scrapedVendorQuotes: [],
    })
    const blob = sections.map((s) => (s.kind === 'text' ? s.text : s.title)).join('\n')
    expect(blob).not.toContain(CATALOG_COPY.currencyConversionRule)
  })

  test('includes stored description, conversion, and acquisition-related sections', () => {
    const item = catalog.getItemDetail('copper')!
    const sections = buildRichTooltipSections(
      item,
      {
        assetBaseUrl: '/',
        scrapedVendorQuotes: [],
      },
      {
        leadingSections: [
          {
            kind: 'text',
            title: CATALOG_COPY.currencyConversion,
            text: CATALOG_COPY.currencyConversionRule,
          },
        ],
      },
    )
    const titles = sections.map((s) => s.title).join(',')
    expect(titles).toContain(CATALOG_COPY.description)
    expect(titles).toContain(CATALOG_COPY.currencyConversion)
    expect(titles).toMatch(/Quest Rewards|Dropped By|Lying in the World/i)
  })
})

describe('loadTooltipDetail', () => {
  test('returns null for unknown catalog items and material presentation', () => {
    expect(loadTooltipDetail(catalog, 'not-a-real-item-id')).toBeNull()
    const material = loadTooltipDetail(catalog, materialTooltipId('small-bone'))
    expect(material?.presentation).toBe('material')
    expect(material?.item?.id).toBe('small-bone')
    const catalogItem = loadTooltipDetail(catalog, 'bekker-axe')
    expect(catalogItem?.presentation).toBe('catalog')
  })

  test('loads copper currency from stored item and silver without item record', () => {
    const copper = loadTooltipDetail(catalog, currencyTooltipId('copper'))
    expect(copper?.presentation).toBe('currency')
    expect(copper?.item?.id).toBe('copper')

    const silver = loadTooltipDetail(catalog, currencyTooltipId('silver'))
    expect(silver?.presentation).toBe('currency')
    expect(silver?.item).toBeNull()
    expect(silver?.priceCopper).toBeUndefined()

    const silverPriced = loadTooltipDetail(catalog, currencyTooltipId('silver', 1510))
    expect(silverPriced?.priceCopper).toBe(1510)
  })
})

describe('material rich tooltip sections', () => {
  test('Small Bone includes stored acquisition sections', () => {
    const item = catalog.getItemDetail('small-bone')!
    const sections = buildRichTooltipSections(item, {
      assetBaseUrl: '/',
      scrapedVendorQuotes: [],
    })
    const text = sections.map((s) => (s.kind === 'text' ? s.text : s.title)).join('\n')
    expect(sections.some((s) => s.title === CATALOG_COPY.description)).toBe(true)
    expect(sections.some((s) => s.title === 'Dropped By' || s.title === CATALOG_COPY.acquisition)).toBe(true)
    expect(text).not.toContain(CATALOG_COPY.materialAcquisitionUnknown)
  })

  test('Rough Bamboo Stalk states missing acquisition plainly', () => {
    const item = catalog.getItemDetail('rough-bamboo-stalk')!
    const sections = buildRichTooltipSections(item, {
      assetBaseUrl: '/',
      scrapedVendorQuotes: [],
    })
    expect(sections.some((s) => s.kind === 'text' && s.text === CATALOG_COPY.materialAcquisitionUnknown)).toBe(true)
  })
})

describe('material acquisition coverage for refinement names', () => {
  test('counts materials with and without stored acquisition sources', () => {
    const db = openNodeSqlite(
      new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname,
    )
    const names = db.all<{ name: string }>('SELECT DISTINCT name FROM refinement_materials ORDER BY name')
    let withInfo = 0
    let withoutInfo = 0
    for (const row of names) {
      const id = catalog.itemIdForMaterialName(row.name)
      expect(id).toBeTruthy()
      const acq =
        db.get<{ n: number }>('SELECT COUNT(*) AS n FROM acquisitions WHERE item_id = ?', [id])?.n ?? 0
      const howToObtain =
        db.get<{ n: number }>(
          `SELECT COUNT(*) AS n FROM item_sections WHERE item_id = ? AND trim(title) = 'How to Obtain'`,
          [id],
        )?.n ?? 0
      const vendors =
        db.get<{ n: number }>('SELECT COUNT(*) AS n FROM item_vendors_full WHERE item_id = ?', [id])
          ?.n ?? 0
      if (acq > 0 || howToObtain > 0 || vendors > 0) withInfo += 1
      else withoutInfo += 1
    }
    expect(names.length).toBe(49)
    expect(withInfo).toBe(40)
    expect(withoutInfo).toBe(9)
  })
})