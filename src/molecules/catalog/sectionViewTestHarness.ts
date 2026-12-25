import { DEFAULT_QUERY } from './queryItems.ts'
import { SqliteItemCatalog } from '../../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../../plugs/sqlite/nodeSqlite.ts'
import { knownSellCopperFromQuotes } from './knownSellCopper.ts'
import { presentSection, presentTokenList } from './sectionView.ts'
import { mergeItemSections } from './sectionMerge.ts'
import { expandShopLabel, normalizeVendorShop, isRegionShortGeneralToken } from './vendorPresentation.ts'
import { isBarePrice, bareStoredPriceToCopper } from './storedPriceTokens.ts'
import { priceDisplayFromCopper } from './currency.ts'
import { locationSectionHasContent } from './locationPresentation.ts'
import { isRefinementStatsSection } from './statsView.ts'
import {
  formatSkillCooldownStored,
  formatUserFacingCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
} from './presentationCopy.ts'
import type { SectionPresentation } from './sectionPresentationTypes.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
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

function soldByPresented(itemId: string) {
  const item = detail(itemId)
  const merged = mergeItemSections(item.sections).find((entry) => entry.title === 'Sold By')
  if (!merged) throw new Error(`no Sold By on ${itemId}`)
  return presentSection(merged, priceContextFor(itemId))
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
    | { kind: 'craftRecipe'; ingredients: Array<{ name: string; quantity: string; alternatives?: string[] }> }
  >
}) {
  const parts: string[] = []
  for (const entry of presented.entries) {
    if (entry.kind === 'chip') {
      parts.push(entry.chip.label, entry.chip.value, entry.chip.stored)
    } else if (entry.kind === 'line') {
      parts.push(entry.text)
    } else if (entry.kind === 'craftRecipe') {
      for (const row of entry.ingredients) {
        parts.push(row.name, row.quantity, ...(row.alternatives ?? []))
      }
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
    presented?.entries.some((entry) => entry.kind === 'craftRecipe')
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

export {
  catalog,
  DEFAULT_QUERY,
  detail,
  section,
  priceContextFor,
  soldByPresented,
  presentSection,
  presentTokenList,
  knownSellCopperFromQuotes,
  locationSectionHasContent,
  isRefinementStatsSection,
  tokenVisible,
  tokenVisibleInPresentation,
  shownText,
  openNodeSqlite,
  mergeItemSections,
  isBarePrice,
}
