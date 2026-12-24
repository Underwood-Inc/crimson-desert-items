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
  presentTokenList,
  mergeItemSections,
  locationSectionHasContent,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view sold by a', () => {
  test('presents Acria Sword Item Stats as separate labeled chips', () => {
    const presented = presentSection(section('acria-sword', 'Item Stats'))
    expect(presented.chips).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Weapons', value: '', stored: 'Weapons' }),
        expect.objectContaining({ label: 'One-Handed Weapons', value: '', stored: 'One-Handed Weapons' }),
        expect.objectContaining({ label: 'Sword', value: '', stored: 'Sword' }),
        expect.objectContaining({ label: 'Legendary', value: '', stored: 'Legendary' }),
        expect.objectContaining({
          label: 'Usable by:',
          value: 'Kliff, Oongka',
          stored: 'Usable by: Kliff, Oongka',
        }),
        expect.objectContaining({ label: 'Attack', value: '10 → 30', stored: 'Attack 10 → 30' }),
        expect.objectContaining({
          label: 'Critical Rate',
          value: 'Lv 1 → Lv 2',
          stored: 'Critical Rate Lv 1 → Lv 2',
        }),
        expect.objectContaining({ label: 'Destruction I', value: '', stored: 'Destruction I' }),
        expect.objectContaining({ label: 'Insight I', value: '', stored: 'Insight I' }),
        expect.objectContaining({ label: 'Locked', value: '', stored: 'Locked' }),
        expect.objectContaining({ label: 'Source', value: 'Loot', stored: 'Source Loot' }),
        expect.objectContaining({
          label: 'Buy',
          value: '1170',
          valueCopper: 117000,
          stored: 'Buy 1170',
          valueKind: 'price',
        }),
        expect.objectContaining({
          label: 'Sell',
          value: '4.45',
          valueCopper: 445,
          stored: 'Sell 4.45',
          valueKind: 'price',
        }),
      ]),
    )
    expect(presented.storedLines).toEqual(
      expect.arrayContaining([
        'A reliable source / location for this item.',
        'A mysterious curved sword imbued with a radiant golden glow. Much like the history of the Crimson Desert, shrouded in mystery to outsiders, this weapon is equally enigmatic. Its ornate patterns and bizarre embellishments suggest the blade was forged for ritualistic purposes.',
      ]),
    )
    expect(shownText(presented)).not.toContain('Weapons One-Handed Weapons Sword Legendary')
  })

  test('keeps recoverable vendor, shop, and price apart and hides the mashed link', () => {
    const item = detail('acria-sword')
    const scraped = catalog.getScrapedPriceQuotes('acria-sword')
    const presented = presentSection(section('acria-sword', 'Recoverable Items'), {
      recoverable: {
        silverPriceBase: item.metrics.price?.base ?? null,
        vendorQuotes: scraped,
        knownSellCopper: knownSellCopperFromQuotes(scraped, item.sellPrice),
      },
    })
    expect(presented.storedLines).toContain(
      'Shops list it here only after you have found it yourself, so you can buy it back if you lose it.',
    )
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.prices?.some((p) => p.label === 'Buyback price' && p.copper === 117000),
      ),
    ).toBe(true)
    const vendorEntries = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendorEntries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          kind: 'vendor',
          seller: 'Gurbit',
          shop: 'Equipment Shop',
          prices: expect.arrayContaining([
            expect.objectContaining({ label: 'Buyback price' }),
          ]),
        }),
      ]),
    )
    expect(shownText(presented)).not.toContain('GurbitEquipment Shop11.7')
  })

  test('labels bare vendor prices on shop listings', () => {
    expect(presentTokenList(['Patrigio', "Patrigio's Secret Shop", '1.20'], 'Vendors').entries).toEqual([
      expect.objectContaining({
        kind: 'vendor',
        seller: 'Patrigio',
        shop: "Patrigio's Secret Shop",
        prices: [
          expect.objectContaining({
            label: 'Buy from vendor',
            copper: 120,
          }),
        ],
      }),
    ])
  })

  test('Grilled Meat Sold By ignores catalog_2 sell amounts when scraped vendor quotes exist', () => {
    const item = detail('grilled-meat')
    const merged = mergeItemSections(item.sections).find((entry) => entry.title === 'Sold By')
    expect(merged).toBeTruthy()
    const presented = presentSection(merged!, priceContextFor('grilled-meat'))
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      vendors.filter(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.prices?.some(
            (price) => price.label === 'Buy from vendor' && price.copper === 14,
          ),
      ),
    ).toHaveLength(0)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Street')).toBe(
      false,
    )
    expect(
      vendors.filter(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Solan' &&
          entry.prices?.some((price) => price.label === 'Buy from vendor'),
      ),
    ).toHaveLength(2)
    const sellIndex = presented.entries.findIndex(
      (entry) =>
        entry.kind === 'vendor' &&
        entry.prices?.some((p) => p.label === 'Sell price' && p.copper === 14),
    )
    expect(sellIndex).toBeGreaterThanOrEqual(0)
  })

  test('Ancient Shield Locations section omitted when only acquisition duplicates remain', () => {
    const item = detail('ancient-shield')
    const loc = item.sections.find((entry) => entry.title === 'Locations')
    expect(loc).toBeTruthy()
    const acquisitionTokens = new Set(
      item.acquisition.flatMap((entry) =>
        entry.type === 'world_location' ? (entry.locations ?? []) : [],
      ),
    )
    const filtered = loc!.lineTokens.filter((token) => !acquisitionTokens.has(token.trim()))
    expect(locationSectionHasContent(filtered)).toBe(false)
  })

  test('Fine Fishing Rod Sold By uses scraped vendor prices not catalog sell tokens', () => {
    const item = detail('fine-fishing-rod')
    const merged = mergeItemSections(item.sections).find((entry) => entry.title === 'Sold By')
    const presented = presentSection(merged!, priceContextFor('fine-fishing-rod'))
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      vendors.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Tranan' &&
          entry.shop === 'Camp Outfitter' &&
          entry.requirement?.includes('After Expanding the Camp'),
      ),
    ).toBe(true)
    expect(
      vendors.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Varin' &&
          entry.shop === 'Vellua Tanner' &&
          entry.prices?.some(
            (price) =>
              price.label === 'Buy from vendor' &&
              price.copper === 4500,
          ),
      ),
    ).toBe(true)
    expect(
      vendors.filter(
        (entry) =>
          entry.prices?.some(
            (price) => price.label === 'Buy from vendor' && price.copper === 3000,
          ),
      ),
    ).toHaveLength(0)
  })

  test('Azurite Sold By drops sell-priced smuggler tokens and black-market duplicates', () => {
    const presented = presentSection(
      detail('azurite').sections.find((entry) => entry.title === 'Sold By')!,
      priceContextFor('azurite'),
    )
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor' && entry.seller)
    expect(vendors.filter((entry) => entry.seller === 'Slywek')).toHaveLength(1)
    expect(vendors.find((entry) => entry.seller === 'Slywek')?.shop).toBe('Bloodsteel Smuggler')
    expect(vendors.find((entry) => entry.seller === 'Randolph')?.shop).toBe('Pailune Smuggler')
    expect(vendors.some((entry) => /BlackMarket/i.test(entry.shop))).toBe(false)
    expect(
      vendors.some((entry) =>
        entry.prices?.some((price) => price.label === 'Buy from vendor' && price.copper === 250),
      ),
    ).toBe(false)
  })

  test('Sold By lists every stored owner seller for Rend III and Shred I', () => {
    for (const [itemId, tokens] of [
      [
        'rend-iii',
        [
          'Vellua Ranch Owner',
          'Dem 19 Owner',
          'Timberton Ranch Owner',
          'Del 1 Owner',
          'Ben',
        ],
      ],
      ['shred-i', ['Svinholt Ranch Owner', 'Kwe 3 Owner', 'Vellua Ranch Owner', 'Dem 19 Owner', 'Ben']],
    ] as const) {
      const presented = soldByPresented(itemId)
      const shown = shownText(presented)
      for (const token of tokens) expect(shown).toContain(token)
    }
  })

  test('Five-Candle Candelabra short General shops match expanded vendor rows', () => {
    const presented = soldByPresented('materials-five-candle-candelabra')
    const tokens = [
      'Richart',
      'Bei General',
      'Berto',
      'Vellua General',
      'Wynstan',
      'Camp General',
    ]
    const shown = shownText(presented)
    for (let tokenIndex = 0; tokenIndex < tokens.length; tokenIndex += 1) {
      const text = tokens[tokenIndex]!
      expect(
        tokenVisible(text, shown, 'Sold By', presented, { soldByTokens: tokens, tokenIndex }),
      ).toBe(true)
    }
    expect(shown).toContain("Pailune Beighen Provisioner's Shop")
    expect(shown).toContain("Vellua Provisioner's Shop")
    expect(shown).toContain('Camp Consumables')
  })
})
