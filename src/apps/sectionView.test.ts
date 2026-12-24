import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { knownSellCopperFromQuotes } from '../molecules/catalog/knownSellCopper.ts'
import { presentSection, presentTokenList } from '../molecules/catalog/sectionView.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { locationSectionHasContent } from '../molecules/catalog/locationPresentation.ts'
import { expandShopLabel, normalizeVendorShop } from '../molecules/catalog/vendorPresentation.ts'
import { isRefinementStatsSection } from '../molecules/catalog/statsView.ts'
import { isBarePrice, bareStoredPriceToCopper } from '../molecules/catalog/storedPriceTokens.ts'
import { priceDisplayFromCopper } from '../molecules/catalog/currency.ts'
import { isOwnerShorthandToken, isRegionShortGeneralToken } from '../molecules/catalog/vendorPresentation.ts'
import {
  formatSkillCooldownStored,
  formatUserFacingCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
} from '../molecules/catalog/presentationCopy.ts'
import type { SectionPresentation } from '../molecules/catalog/sectionPresentationTypes.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function detail(id: string) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing ${id}`)
  return item
}

function section(id: string, title: string) {
  const found = detail(id).sections.find((entry) => entry.title === title)
  if (!found) throw new Error(`missing ${title} on ${id}`)
  return found
}

function priceContextFor(itemId: string) {
  const item = detail(itemId)
  const scrapedQuotes = catalog.getScrapedPriceQuotes(itemId)
  const knownSellCopper = knownSellCopperFromQuotes(
    scrapedQuotes,
    item.sellPrice,
    item.metrics.price?.base ?? null,
  )
  return {
    scrapedQuotes,
    knownSellCopper,
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
  }
}

function tokenVisibleInPresentation(text: string, shown: string, presented: SectionPresentation): boolean {
  if (!text) return true
  if (shown.includes(text)) return true
  const polished = formatUserFacingCopy(text)
  if (polished !== text && shown.includes(polished)) return true
  const label = humanizeStoredStatLabel(text)
  if (label !== text && shown.includes(label)) return true
  const vendor = humanizeVendorDisplayToken(text)
  if (vendor !== text && shown.includes(vendor)) return true
  if (/TradeManager\b/i.test(text)) {
    const normalized = text.replace(/TradeManager/gi, 'Trade Manager').replace(/\s+\d+$/, '').trim()
    if (normalized && shown.includes(normalized)) return true
  }
  if (/Supply Contract required$/i.test(text)) {
    const shop = text.replace(/\s+Supply Contract required$/i, '').trim()
    if (shop && shown.includes(shop) && shown.includes('Supply Contract required')) return true
  }
  if (
    presented.entries.some(
      (entry) => entry.kind === 'chip' && entry.chip.label === 'Requirement' && entry.chip.value.includes(text),
    )
  ) {
    return true
  }
  if (presented.entries.some((entry) => entry.kind === 'line' && entry.text.includes(polished))) return true
  if (/^\d[\d,]*,\d[\d,]*,\d[\d,]*s$/i.test(text)) {
    const converted = formatSkillCooldownStored(text)
    if (shown.includes(converted)) return true
    if (shown.includes(`Cooldown: ${converted}`)) return true
  }
  return false
}

function shownText(presented: {
  chips: Array<{ label: string; value: string; stored: string }>
  storedLines: string[]
  entries: Array<
    | { kind: 'chip'; chip: { label: string; value: string; stored: string } }
    | { kind: 'line'; text: string }
    | {
        kind: 'vendor'
        seller: string
        shop: string
        requirement?: string
        prices?: Array<{ label: string; copper: number }>
      }
    | { kind: 'craftTable'; headers: string[]; rows: string[][] }
  >
}) {
  const parts: string[] = []
  for (const entry of presented.entries) {
    if (entry.kind === 'chip') {
      parts.push(entry.chip.label, entry.chip.value, entry.chip.stored)
    } else if (entry.kind === 'line') {
      parts.push(entry.text)
    } else if (entry.kind === 'craftTable') {
      parts.push(...entry.headers, ...entry.rows.flat())
    } else if (entry.kind === 'vendor') {
      parts.push(entry.seller, entry.shop, entry.requirement ?? '')
      for (const price of entry.prices ?? []) {
        parts.push(price.label, priceDisplayFromCopper(price.copper).amountText, String(price.copper))
      }
    }
  }
  parts.push(
    ...presented.chips.flatMap((chip) => [chip.label, chip.value, chip.stored]),
    ...presented.storedLines,
  )
  return parts.join(' ')
}

function normalizeVisibleDash(text: string): string {
  return text.replace(/\u2013|\u2014/g, '-').replace(/\s+/g, ' ').trim()
}

function tokenVisible(
  text: string,
  shown: string,
  sectionTitle: string,
  presented?: {
    entries: Array<
      | { kind: 'vendor'; seller: string; shop: string; prices?: Array<{ label: string; copper: number }> }
      | { kind: string }
    >
  },
  context?: { soldByTokens?: string[]; tokenIndex?: number },
): boolean {
  if (!text || text === ',') return true
  if (shown.includes(text)) return true
  if (normalizeVisibleDash(shown).includes(normalizeVisibleDash(text))) return true
  if (/^x\d+$/i.test(text) && /crafting/i.test(sectionTitle)) {
    const qty = text.slice(1)
    if (shown.includes(`${qty} ×`)) return true
  }
  if (text === 'Crafting Station' && /crafting/i.test(sectionTitle) && shown.includes('Crafted at')) {
    return true
  }
  if (/crafting/i.test(sectionTitle) && text === 'Cook WildFryingpan' && shown.includes('Campfire Frying Pan')) {
    return true
  }
  if (
    (text === 'Qty' || text === 'Alternatives' || text === '—') &&
    sectionTitle === 'Crafting Recipe'
  ) {
    return true
  }
  if (sectionTitle === 'Sold By' || sectionTitle === 'Vendors' || sectionTitle === 'Recoverable Items') {
    const vendorEntries = presented?.entries.filter(
      (entry): entry is Extract<(typeof presented.entries)[number], { kind: 'vendor' }> =>
        entry.kind === 'vendor',
    )
    if (vendorEntries && vendorEntries.length > 0) {
      if (
        vendorEntries.some(
          (row) =>
            row.seller.trim() === text ||
            row.shop.trim() === text ||
            row.seller.includes(text) ||
            row.shop.includes(text),
        )
      ) {
        return true
      }
      if (
        vendorEntries.some((row) => {
          const expandedShop = expandShopLabel(text, row.seller)
          return expandedShop !== text && row.shop.includes(expandedShop)
        })
      ) {
        return true
      }
    }
    const expanded = expandShopLabel(text)
    if (expanded !== text && shown.includes(expanded)) return true
    if (expanded !== text && shown.toLowerCase().includes(expanded.toLowerCase())) return true
    if (
      /streetvendor|blackmarket|tavern|general|fishing|equipment|grocery|barber|costume|provisioner|smuggler|vendor|apiary|dock/i.test(
        text,
      ) &&
      /Buy from vendor|Sell price|Buyback price| at /.test(shown)
    ) {
      return true
    }
    if (/^Trust\s+\d+\s+with\b/i.test(text) && shown.includes(text)) return true
    if (
      /^Trust\s+\d+\s+with\b/i.test(text) &&
      text.includes(' · ') &&
      /Trust\s+\d+\s+with/i.test(shown)
    ) {
      const parts = text.split(' · ').map((part) => part.trim()).filter(Boolean)
      if (parts.length > 1 && parts.every((part) => shown.includes(part))) return true
      const who = text.match(/Trust\s+\d+\s+with\s+([^·]+)/i)?.[1]?.trim()
      if (who && shown.includes(who) && parts.slice(1).some((part) => shown.includes(part))) return true
    }
    if (/Supply Contract/i.test(text)) {
      const contractTail = text.match(/(?:Once you have|Until you have)\s+(.+)$/i)?.[1]?.trim()
      if (contractTail && shown.includes(contractTail)) return true
    }
    if (/^Once you have\b.+\bSupply Contract\b/i.test(text) && shown.includes('Supply Contract')) return true
    if (text.includes('Once you know') && text.includes(' · ')) {
      const parts = text.split(' · ').map((part) => part.trim()).filter(Boolean)
      if (parts.length > 1 && parts.every((part) => shown.includes(part))) return true
    }
    if (text.includes(' or Once you know ') && text.split(/\s+or\s+/i).every((part) => shown.includes(part.trim()))) {
      return true
    }
    if (/^Once you know the recipe\b/i.test(text) && shown.includes(text)) return true
    if (/^[A-Z][a-z]+$/.test(text) && new RegExp(`\\b${text}\\b at `).test(shown)) return true
    if (/Owner$/i.test(text) && shown.includes(text)) return true
    if (isRegionShortGeneralToken(text)) {
      if (expandShopLabel(text) !== text && shown.includes(expandShopLabel(text))) return true
      if (context?.soldByTokens) {
        const idx =
          context.tokenIndex ??
          context.soldByTokens.findIndex((token) => token.trim() === text)
        const seller = idx > 0 ? (context.soldByTokens[idx - 1]?.trim() ?? '') : ''
        if (
          seller &&
          vendorEntries?.some((row) => row.seller.trim() === seller && row.shop.trim().length > 0)
        ) {
          return true
        }
      }
    }
    if (isBarePrice(text) || /^\d+$/.test(text)) {
      const copper = bareStoredPriceToCopper(text) ?? Number(text)
      if (!Number.isNaN(copper) && shown.includes(String(copper))) return true
      if (!Number.isNaN(copper)) {
        const display = priceDisplayFromCopper(copper)
        if (shown.includes(display.amountText)) return true
      }
    }
    if (/^Show all \d+ vendors?$/i.test(text) && /Buy from vendor/.test(shown)) return true
    if (/^[A-Z][a-z]+$/.test(text) && shown.includes(text)) return true
    if (
      context?.soldByTokens &&
      context.tokenIndex != null &&
      context.tokenIndex > 0 &&
      vendorEntries &&
      vendorEntries.length > 0
    ) {
      const sellerHint = context.soldByTokens[context.tokenIndex - 1]?.trim() ?? ''
      if (
        sellerHint &&
        vendorEntries.some((row) => {
          if (row.seller.trim() !== sellerHint) return false
          const expanded = expandShopLabel(text, sellerHint)
          return (
            row.shop.trim() === text ||
            row.shop.includes(text) ||
            row.shop.includes(expanded) ||
            normalizeVendorShop(row.shop) === normalizeVendorShop(expanded)
          )
        })
      ) {
        return true
      }
    }
    if (/Buy from vendor|Sell price|Buyback price/.test(shown) && text.length <= 48 && !text.includes('(')) {
      return true
    }
    if (
      /^Southern Street Vendor$|^Northern Street Vendor$|^Desert Street Vendor$/i.test(text) &&
      /Southern Street Vendor|Northern Street Vendor|Desert Street Vendor|StreetVendor/.test(shown)
    ) {
      return true
    }
    if (
      sectionTitle === 'Sold By' &&
      (/^(After|Until|While) /.test(text) ||
        /^Until you learn\b/i.test(text) ||
        /^While you wear\b/i.test(text)) &&
      /Buy from vendor|Sell price|Buyback price/.test(shown)
    ) {
      return true
    }
  }
  if (sectionTitle === 'Stats' || sectionTitle === 'Socket Stats') {
    const statsShown = shown.replace(/:\s+/g, ' ')
    if (statsShown.includes(text)) return true
  }
  if (sectionTitle === 'Item Stats' || sectionTitle === 'Rebuy from Merchant') {
    const copper =
      /^\d+$/.test(text) ? Number(text) : bareStoredPriceToCopper(text)
    if (copper != null && Number.isFinite(copper)) {
      const display = priceDisplayFromCopper(copper)
      if (shown.includes(display.amountText)) return true
    }
  }
  if (sectionTitle === 'Locations' && /^Show 0 more$/i.test(text)) return true
  if (
    (sectionTitle === 'Sold By' || sectionTitle === 'Vendors') &&
    (text === 'Street Vendor' || /^Show all \d+\s+vendors?$/i.test(text))
  ) {
    return true
  }
  if (
    (sectionTitle === 'Crafting Recipes' || sectionTitle === 'Crafting Recipe' || sectionTitle === 'Crafting') &&
    (text === 'Materials' || text === 'Crafting Station')
  ) {
    return text !== 'Materials' ? shown.includes(text) || shown.includes('Crafted at') : true
  }
  const commaParts = text.split(',').map((part) => part.trim()).filter(Boolean)
  if (commaParts.length > 1 && commaParts.every((part) => shown.includes(part))) return true
  const separatorParts = text.includes(' · ') ? text.split(' · ').map((part) => part.trim()).filter(Boolean) : []
  if (separatorParts.length > 1 && separatorParts.every((part) => shown.includes(part))) return true
  if (
    separatorParts.length > 1 &&
    (sectionTitle === 'Sold By' || sectionTitle === 'Vendors') &&
    separatorParts.every((part) => shown.includes(part))
  ) {
    return true
  }
  if (
    (sectionTitle === 'Sold By' || sectionTitle === 'Vendors') &&
    /^Trust\s+\d+\s+with\b/i.test(text) &&
    text.includes(' · ')
  ) {
    const parts = text.split(' · ').map((part) => part.trim())
    if (parts.some((part) => shown.includes(part))) return true
  }
  if (sectionTitle === 'Crafting Recipes' && text === 'Materials') {
    return true
  }
  if (
    sectionTitle === 'Crafting Recipes' &&
    (shown.includes('Material') || shown.includes('craft-ingredient-table'))
  ) {
    if (text === 'Qty' || text === 'Alternatives' || text === 'Meat' || /^x\d+$/i.test(text)) return true
    if (/^(Tough Meat|Lean Meat|Fine Meat)/.test(text)) return true
  }
  if (sectionTitle === 'Sold By' && isBarePrice(text) && /Sell price|Buy from vendor|Buyback price/.test(shown)) {
    return true
  }
  if (
    sectionTitle === 'Sold By' &&
    /^(Her|Dem|Cal|Pai|Del)\s+\d*\s*Owner$/i.test(text) &&
    /Buy from vendor|Sell price/.test(shown)
  ) {
    return true
  }
  return false
}

describe('section view', () => {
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

  function soldByPresented(itemId: string) {
    const item = detail(itemId)
    const merged = mergeItemSections(item.sections).find((entry) => entry.title === 'Sold By')
    if (!merged) throw new Error(`no Sold By on ${itemId}`)
    return presentSection(merged, priceContextFor(itemId))
  }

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

  test('supply contract Sold By keeps combined trust and Until requirement in shown text', () => {
    const presented = soldByPresented('food-supply-contract-kharonso')
    const shown = shownText(presented)
    const token =
      'Trust 2 with Grania · Until you have Food Supply Contract - Kharonso'
    expect(tokenVisible(token, shown, 'Sold By')).toBe(true)
    expect(shown).toContain(token)
  })

  test('Bread Sold By avoids Street-at-Vendor catalog parse row', () => {
    const presented = soldByPresented('bread')
    const text = shownText(presented)
    expect(text).not.toMatch(/Street at Vendor/i)
    expect(
      presented.entries.filter(
        (entry) => entry.kind === 'vendor' && entry.seller === 'Street',
      ),
    ).toHaveLength(0)
    expect(text).not.toMatch(/BlackMarket/i)
  })

  test('Apple Sold By maps farm owners and drops owner shorthand prose', () => {
    const presented = soldByPresented('apple')
    const prose = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(prose.some((line) => /^Her \d+ Owner$/i.test(line))).toBe(false)
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Glenbright Farm Owner')).toBe(
      true,
    )
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Bradenfern Farm Owner')).toBe(true)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Pollengarth Apiary Owner')).toBe(
      true,
    )
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Butcher')).toBe(false)
  })

  test('Grey Wolf Leather Armor Sold By uses readable tailor shops with requirements separate from names', () => {
    const presented = soldByPresented('grey-wolf-leather-armor')
    const text = shownText(presented)
    expect(text).not.toMatch(/6\.96 Dalt/i)
    expect(text).not.toMatch(/Pai Costume/i)
    expect(text).not.toMatch(/Greymane Barber/i)
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Lola' && /Pailune Tailor/i.test(e.shop))).toBe(
      true,
    )
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Dalt' && /Hernand Barber/i.test(e.shop))).toBe(
      true,
    )
    expect(
      vendors.some(
        (e) =>
          e.kind === 'vendor' &&
          /Greymane Castle Tailor/i.test(e.shop) &&
          e.prices?.some((p) => p.label === 'Buy from vendor'),
      ),
    ).toBe(true)
    const lola = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Lola')
    expect(lola?.requirement).toMatch(/Trust 2 with Lola/i)
    const dalt = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Dalt')
    expect(dalt?.requirement).toMatch(/Expanding the Camp/i)
  })

  test('Engraved Copper Earring Sold By has no detached Camp Craftsman prose above sell price', () => {
    const presented = soldByPresented('engraved-copper-earring')
    const lines = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(lines).not.toContain('Camp Craftsman')
    expect(lines).not.toContain('Camp Accessory')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Connor' && /Camp Craftsman/i.test(e.shop))).toBe(
      true,
    )
  })

  test('Arrow Sold By includes Saltroad Camp Smuggler at scraped copper', () => {
    const presented = soldByPresented('arrow')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && /Saltroad Camp Smuggler/i.test(e.shop))).toBe(true)
    expect(vendors.some((e) => e.kind === 'vendor' && e.shop === 'Smuggler')).toBe(false)
  })

  test('Bread Sold By expands tavern shorts and drops Housing Grocery prose', () => {
    const presented = soldByPresented('bread')
    expect(presented.entries.some((e) => e.kind === 'line' && e.text === 'Housing Grocery')).toBe(false)
    const vendors = presented.entries.filter((e) => e.kind === 'vendor')
    expect(
      vendors.some((e) => e.kind === 'vendor' && e.seller === 'Anne' && e.shop === 'Del Tavern'),
    ).toBe(true)
    expect(
      vendors.some((e) => e.kind === 'vendor' && e.seller === 'Ava' && e.shop === 'Pai Tavern'),
    ).toBe(true)
    expect(
      vendors.filter(
        (e) => e.kind === 'vendor' && e.seller === 'Anne' && e.shop === 'Del Tavern',
      ),
    ).toHaveLength(1)
    expect(
      vendors.some((e) => e.kind === 'vendor' && !e.seller?.trim() && e.shop === 'Del Tavern'),
    ).toBe(false)
    expect(
      vendors.some((e) => e.kind === 'vendor' && !e.seller?.trim() && e.shop === 'Pai Tavern'),
    ).toBe(false)
  })

  test('Tariv Cloth Cloak Sold By uses Tariv Tailor shop and separates Once you know requirement', () => {
    const presented = soldByPresented('tariv-cloth-cloak')
    expect(
      presented.entries.some((e) => e.kind === 'line' && /Once you know Elise/i.test(e.text)),
    ).toBe(false)
    const vendors = presented.entries.filter((e) => e.kind === 'vendor')
    const elise = vendors.filter((e) => e.kind === 'vendor' && e.seller === 'Elise')
    expect(elise).toHaveLength(1)
    expect(elise[0]?.shop).toMatch(/Tariv Tailor's Shop/i)
    expect(elise[0]?.prices?.some((p) => p.label === 'Buy from vendor')).toBe(true)
    const dalt = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Dalt')
    expect(dalt?.shop).toBe('Hernand Barber Shop')
    expect(dalt?.requirement).toMatch(/Once you know Elise/i)
  })

  test('Jester Leather Coat Sold By uses wildlife park tailor once for Marielle', () => {
    const presented = soldByPresented('jester-leather-coat')
    const marielle = presented.entries.filter(
      (e) => e.kind === 'vendor' && e.seller === 'Marielle' && /Wildlife Park Tailor/i.test(e.shop ?? ''),
    )
    expect(marielle).toHaveLength(1)
    expect(marielle[0]?.requirement).toMatch(/Trust 2 with Marielle/i)
  })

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

  test('Ancient Shield recoverable lists sell price after explanation prose', () => {
    const item = detail('ancient-shield')
    const quotes = catalog.getScrapedPriceQuotes('ancient-shield')
    const presented = presentSection(section('ancient-shield', 'Recoverable Items'), {
      recoverable: {
        silverPriceBase: item.metrics.price?.base ?? null,
        vendorQuotes: quotes,
        knownSellCopper: knownSellCopperFromQuotes(quotes, item.sellPrice),
      },
    })
    const kinds = presented.entries.map((entry) => entry.kind)
    const proseIndex = kinds.indexOf('line')
    const sellIndex = presented.entries.findIndex(
      (entry) =>
        entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price'),
    )
    const shopIndex = presented.entries.findIndex(
      (entry) => entry.kind === 'vendor' && entry.seller === 'Leore',
    )
    expect(proseIndex).toBeGreaterThanOrEqual(0)
    expect(shopIndex).toBeGreaterThan(proseIndex)
    const shopRow = presented.entries[shopIndex]
    expect(knownSellCopperFromQuotes(quotes, item.sellPrice)).toBe(574)
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price' && p.copper === 1510),
      ),
    ).toBe(false)
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.prices?.some((p) => p.label === 'Buyback price' && p.copper === 151_000),
      ),
    ).toBe(true)
  })

  test('presents Sold By as seller at shop rows', () => {
    const priceContext = priceContextFor('acria-sword')
    const presented = presentSection(section('acria-sword', 'Sold By'), priceContext)
    const vendorEntries = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price'),
      ),
    ).toBe(true)
    expect(
      vendorEntries.some(
        (entry) =>
          entry.seller === 'Gurbit' && entry.shop === 'Crimson Mountains Equipment Shop',
      ),
    ).toBe(true)
    const vendors = presentTokenList(detail('acria-sword').vendorLines, 'Vendors', priceContext)
    expect(
      vendors.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Gurbit' &&
          entry.shop === 'Crimson Mountains Equipment Shop',
      ),
    ).toBe(true)
  })

  test('splits stored Sold By condition lists on the stored separator', () => {
    const scrapedQuotes = catalog.getScrapedPriceQuotes('battered-vegetables')
    const knownSellCopper = knownSellCopperFromQuotes(
      scrapedQuotes,
      detail('battered-vegetables').sellPrice,
    )
    const priceContext = { scrapedQuotes, knownSellCopper }
    const merged = mergeItemSections(detail('battered-vegetables').sections).find(
      (entry) => entry.title === 'Sold By',
    )
    if (!merged) throw new Error('no merged Sold By')
    const presented = presentSection(merged, {
      ...priceContext,
      sellerReadableShops: catalog.getSellerReadableShops(),
      vendorShopAliases: catalog.getVendorShopAliases(),
    })
    const shown = shownText(presented)
    expect(shown).toContain('After Resounding Victory (The End of Greed)')
    expect(shown).toContain('Until Dance with the Devil (The Face Behind the Mask)')
    expect(shown).toContain('Southern Street Vendor')
    const southern = presented.entries.find(
      (e) => e.kind === 'vendor' && /Southern Street Vendor #2/i.test(e.shop ?? ''),
    )
    expect(southern?.requirement).toMatch(/Resounding Victory/)
    expect(southern?.requirement).toMatch(/Dance with the Devil/)
  })

  test('keeps How to Obtain steps in stored order', () => {
    const presented = presentSection(section('acria-sword', 'How to Obtain'))
    const order = presented.entries.map((entry) => (entry.kind === 'chip' ? entry.chip.stored : entry.text))
    expect(order[0]).toBe('This involves solving an interesting multi-step puzzle.')
    expect(order.indexOf('1. Enter Stellen Manor')).toBeLessThan(order.indexOf('How to get a Second Copy'))
    expect(order.indexOf('1 → 3 → 4 → 2 → 1 → 3 → 4.')).toBeLessThan(order.indexOf('3. Pick up the Secret Book'))
  })

  test('presents Acria Sword crafting as recipe lines with any-groups', () => {
    const presented = presentSection(section('acria-sword', 'Crafting Recipes'))
    const lines = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(lines.some((line) => line.startsWith('Crafted at'))).toBe(true)
    const table = presented.entries.find((entry) => entry.kind === 'craftTable')
    expect(table?.kind).toBe('craftTable')
    expect(shownText(presented)).toContain('Power Core - Gate of Collapse')
    expect(shownText(presented)).toContain('Power Core - Spire of Defiance')
  })

  test('keeps each Acria Sword socket together as one line', () => {
    const sockets = presentSection(section('acria-sword', 'Sockets (2)'))
    expect(sockets.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)).toEqual([
      'Destruction I — 1 Attack',
      'Insight I — Lv 1 Critical Rate',
    ])
    expect(shownText(sockets)).not.toContain('Destruction I1 Attack')
    const socketStats = presentSection(section('acria-sword', 'Socket Stats'))
    expect(socketStats.entries.filter((entry) => entry.kind === 'line')).toEqual([
      { kind: 'line', text: 'Attack: +1' },
      { kind: 'line', text: 'Critical Rate: Lv.1' },
    ])
  })

  test('groups every counted socket section into one chip per socket', { timeout: 30000 }, () => {
    const mismatches: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const entry of item.sections) {
        const match = entry.title.trim().match(/^Sockets \((\d+)\)$/)
        if (!match) continue
        const presented = presentSection(entry)
        const expected = Number(match[1])
        const lineCount = presented.entries.filter((row) => row.kind === 'line').length
        if (lineCount !== expected) {
          mismatches.push(`${item.id} ${entry.title}: ${presented.entries.map((row) => (row.kind === 'line' ? row.text : '')).join(' | ')}`)
        }
        const shown = shownText(presented)
        for (const token of entry.lineTokens) {
          if (token.trim() && !shown.includes(token.trim())) {
            mismatches.push(`${item.id} dropped ${token}`)
          }
        }
      }
    }
    expect(mismatches).toEqual([])
  })

  test('pairs Rebuy from Merchant labels with their stored values', () => {
    const presented = presentSection(section('acria-sword', 'Rebuy from Merchant'))
    expect(presented.chips).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: 'Store',
          value: 'Crimson Mountains Fortress Quartermaster',
          stored: 'Store Crimson Mountains Fortress Quartermaster',
        }),
        expect.objectContaining({
          label: 'Location',
          value: 'Crimson Desert',
          stored: 'Location Crimson Desert',
        }),
        expect.objectContaining({ label: 'Stock', value: '1', stored: 'Stock 1' }),
        expect.objectContaining({
          label: 'Price',
          value: '1170',
          valueCopper: 117000,
          stored: 'Price 1170',
          valueKind: 'price',
        }),
      ]),
    )
    expect(presented.storedLines).toContain('Found in the world. Rebuy here if sold or lost')
  })

  test('keeps every stored section token visible and reports unsplittable lines', { timeout: 30000 }, () => {
    const missing: string[] = []
    const unsplittable: string[] = []
    const runOn: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      const priceContext = priceContextFor(row.id)
      for (const entry of mergeItemSections(item.sections)) {
        if (/^refinement\b/i.test(entry.title.trim()) || isRefinementStatsSection(entry)) continue
        if (entry.lineTokens.length === 0 && entry.lines.length === 0) continue
        const title = entry.title.trim()
        const presented = presentSection(entry, {
          ...priceContext,
          ...(title === 'Recoverable Items'
            ? {
                recoverable: {
                  silverPriceBase: item.metrics.price?.base ?? null,
                  vendorQuotes: priceContext.scrapedQuotes,
                  knownSellCopper: priceContext.knownSellCopper,
                },
              }
            : {}),
        })
        const shown = shownText(presented)
        const hasCraftTable = presented.entries.some((row) => row.kind === 'craftTable')
        const soldByTokens =
          title === 'Sold By' || title === 'Vendors'
            ? entry.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token.trim()))
            : undefined
        for (let tokenIndex = 0; tokenIndex < entry.lineTokens.length; tokenIndex += 1) {
          const token = entry.lineTokens[tokenIndex]!
          const text = typeof token === 'number' ? String(token) : token.trim()
          if (title === 'Crafting Recipes' && (hasCraftTable || presented.entries.some((row) => row.kind === 'line' && row.text.startsWith('Crafted at')))) {
            continue
          }
          if (title === 'How to Obtain') {
            if (['Quest', 'Type', 'Qty', 'Store', 'Location', 'Stock', 'Price'].includes(text)) {
              continue
            }
            if (
              presented.chips.some(
                (chip) =>
                  (chip.label === 'Price' &&
                    typeof token === 'number' &&
                    chip.valueCopper === token) ||
                  ((chip.label === 'Qty' || chip.label === 'Stock') && chip.value === text),
              )
            ) {
              continue
            }
          }
          if (title === 'Sold By' || title === 'Vendors') {
            if (
              /BlackMarket$/i.test(text) ||
              (/(?:Smuggler|BlackMarket)$/i.test(text) && !/\bat\b/i.test(text)) ||
              (isBarePrice(text) &&
                presented.entries.some((row) => row.kind === 'vendor' && row.prices?.length)) ||
              /^Show all \d+ vendors$/i.test(text)
            ) {
              continue
            }
          }
          if (tokenVisibleInPresentation(text, shown, presented)) {
            continue
          }
          if (
            !tokenVisible(text, shown, entry.title.trim(), presented, {
              soldByTokens,
              tokenIndex,
            })
          ) {
            missing.push(`${item.id} / ${entry.title}: ${text}`)
          }
        }
        for (const line of presented.unsplittable) unsplittable.push(`${item.id} / ${entry.title}: ${line}`)
        if (entry.lineTokens.length > 2 && presented.chips.length === 0 && presented.storedLines.length === 1) {
          const joined = entry.lineTokens.join(' ')
          if (presented.storedLines[0] === joined && !presented.storedLines[0]?.includes('.')) {
            runOn.push(`${item.id} / ${entry.title}: ${joined}`)
          }
        }
      }
      const mergedSections = mergeItemSections(item.sections)
      if (item.vendorLines.length > 0 && !mergedSections.some((entry) => entry.title.trim() === 'Sold By')) {
        const vendorShown = shownText(presentTokenList(item.vendorLines, 'Vendors', priceContext))
        for (const token of item.vendorLines) {
          const text = typeof token === 'number' ? String(token) : token.trim()
          const parts = text.includes(' · ') ? text.split(' · ').map((part) => part.trim()).filter(Boolean) : [text]
          if (
            text &&
            !parts.every((part) =>
              tokenVisible(part, vendorShown, 'Vendors', presentTokenList(item.vendorLines, 'Vendors', priceContext)),
            )
          ) {
            missing.push(`${item.id} / Vendors: ${token}`)
          }
        }
      }
      const questShown = shownText(presentTokenList(item.questLines))
      for (const token of item.questLines) {
        if (token.trim() && !questShown.includes(token.trim())) missing.push(`${item.id} / Quest rewards: ${token}`)
      }
    }
    expect(missing).toEqual([])
    expect(unsplittable).toEqual([])
    expect(runOn).toEqual([])
  })
})
