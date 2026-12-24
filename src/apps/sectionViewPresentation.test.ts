import { describe, expect, test } from 'vitest'
import {
  catalog,
  detail,
  section,
  priceContextFor,
  presentSection,
  knownSellCopperFromQuotes,
  soldByPresented,
  tokenVisible,
  tokenVisibleInPresentation,
  shownText,
  openNodeSqlite,
  mergeItemSections,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view presentation a', () => {
  test('Rabbit Leather Mask Sold By uses House Thorel tailor once for Greta', () => {
    const presented = soldByPresented('rabbit-leather-mask')
    const greta = presented.entries.filter(
      (e) => e.kind === 'vendor' && e.seller === 'Greta' && /House Thorel Tailor/i.test(e.shop ?? ''),
    )
    expect(greta).toHaveLength(1)
  })

  test('Battered Vegetables Sold By attaches quest window to vendors not as orphan prose', () => {
    const presented = soldByPresented('battered-vegetables')
    const prose = presented.entries.filter((e) => e.kind === 'line').map((e) => e.text)
    expect(prose.some((t) => /^Until Dance with the Devil/i.test(t))).toBe(false)
    const vendors = presented.entries.filter((e) => e.kind === 'vendor')
    const southern = vendors.find(
      (e) => e.kind === 'vendor' && /Southern Street Vendor #2/i.test(e.shop ?? ''),
    )
    expect(southern?.requirement).toMatch(/Resounding Victory/i)
    expect(southern?.requirement).toMatch(/Dance with the Devil/i)
    const gwendolyn = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Gwendolyn')
    const agnes = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Agnes')
    expect(gwendolyn?.requirement).toMatch(/Resounding Victory/i)
    expect(gwendolyn?.requirement).toMatch(/Dance with the Devil/i)
    expect(agnes?.requirement).toMatch(/Resounding Victory/i)
  })

  test('Bread Sold By resolves bare Cook and Smuggler roles to readable shops', () => {
    const presented = soldByPresented('bread')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.every((e) => e.kind === 'vendor' && e.shop !== 'Cook' && e.shop !== 'Smuggler')).toBe(true)
    expect(vendors.some((e) => e.kind === 'vendor' && /Saltroad Camp Smuggler/i.test(e.shop))).toBe(true)
  })

  test('Copper Ore Sold By does not pair Odeck General with street vendors', () => {
    const vendors = soldByPresented('copper-ore').entries.filter((entry) => entry.kind === 'vendor')
    expect(
      vendors.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Odeck General' &&
          /Street Vendor/i.test(entry.shop ?? ''),
      ),
    ).toBe(false)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Tobit')).toBe(true)
  })

  test('Feather Sold By attaches Greymanes requirement to provisioners instead of loose prose', () => {
    const presented = soldByPresented('feather')
    expect(
      presented.entries.some(
        (entry) => entry.kind === 'line' && /After Greymanes Reunited/i.test(entry.text),
      ),
    ).toBe(false)
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Alden' &&
          entry.requirement?.includes('Greymanes Reunited'),
      ),
    ).toBe(true)
  })

  test('Satisfying Grilled Fruit Sold By has desert street vendor and mysterious shop without Street seller', () => {
    const presented = soldByPresented('satisfying-grilled-fruit')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      vendors.some(
        (entry) =>
          entry.kind === 'vendor' &&
          (/Desert Street Vendor #2/i.test(entry.shop ?? '') ||
            /Desert Street Vendor/i.test(entry.shop ?? '')),
      ),
    ).toBe(true)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.shop === 'Mysterious Shop')).toBe(true)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Street')).toBe(false)
    expect(
      presented.entries.some((entry) => entry.kind === 'line' && entry.text === 'Mirage Merchant'),
    ).toBe(false)
  })

  test('Sold By presentation has no catalog-wide street-at-vendor or owner-shorthand prose', { timeout: 60_000 }, () => {
    const db = openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname)
    const ids = db
      .all<{ item_id: string }>(`SELECT DISTINCT item_id AS item_id FROM item_sections WHERE title = 'Sold By'`)
      .map((row) => row.item_id)
    const bad: string[] = []
    for (const itemId of ids) {
      const item = catalog.getItemDetail(itemId)
      if (!item) continue
      const merged = mergeItemSections(item.sections).find((entry) => entry.title === 'Sold By')
      if (!merged) continue
      const presented = presentSection(merged, priceContextFor(itemId))
      const text = shownText(presented)
      if (/Street at Vendor/i.test(text) || /\bVendor Southern Street Vendor\b/i.test(text)) {
        bad.push(`${itemId}: street-vendor mash`)
      }
      if (presented.entries.some((entry) => entry.kind === 'vendor' && entry.seller === 'Street')) {
        bad.push(`${itemId}: seller Street`)
      }
      if (
        presented.entries.some(
          (entry) => entry.kind === 'line' && /^(?:Her|Dem|Del|Cal|Pai)\s+\d+\s+Owner$/i.test(entry.text),
        )
      ) {
        bad.push(`${itemId}: owner shorthand prose`)
      }
    }
    expect(bad).toEqual([])
  })

  test('Abyssal Rays Sold By maps Brek to Demeniss Smuggler at scraped vendor copper', () => {
    const presented = presentSection(
      detail('abyssal-rays').sections.find((entry) => entry.title === 'Sold By')!,
      priceContextFor('abyssal-rays'),
    )
    expect(
      presented.entries.some((entry) => entry.kind === 'line' && /Smuggler$/i.test(entry.text)),
    ).toBe(false)
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      vendors.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Brek' &&
          entry.shop === 'Demeniss Smuggler' &&
          entry.prices?.some(
            (price) => price.copper === 4026,
          ),
      ),
    ).toBe(true)
  })

  test('Fishing Rod Sold By resolves short General tokens via catalog seller index', () => {
    const presented = presentSection(section('fishing-rod', 'Sold By'), priceContextFor('fishing-rod'))
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    const row = (seller: string, shop: string) =>
      vendors.find((entry) => entry.kind === 'vendor' && entry.seller === seller && entry.shop === shop)
    expect(row('Ronnard', "Pailune Provisioner's Shop")?.prices?.[0]?.copper).toBe(15)
    expect(row('Richart', "Pailune Beighen Provisioner's Shop")).toBeTruthy()
    expect(row('Kiki', "Demeniss Provisioner's Shop")).toBeTruthy()
    expect(vendors.some((entry) => /\b\w+ General$/i.test(entry.shop))).toBe(false)
    const greymane = vendors.find(
      (entry) => entry.kind === 'vendor' && entry.shop === 'Greymane Castle Consumables',
    )
    expect(greymane).toBeTruthy()
    expect(greymane?.seller).toBe('')
  })
})
