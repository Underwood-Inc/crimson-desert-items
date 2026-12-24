import { bareStoredPriceToCopper, isBarePrice } from './storedPriceTokens.ts'

/** Short Sold By shop tokens → fuller labels seen in Recoverable Items (presentation only). */
const SHOP_LABEL_EXPANSIONS: Record<string, string> = {
  'Del Equipment': 'Delesyia Equipment Shop',
  'Dem Equipment': 'Demeniss Equipment Shop',
  'Her Equipment': 'Hernand Equipment Shop',
  'Pai Equipment': 'Pailune Equipment Shop',
  'Cal Equipment': 'Calphade Equipment Shop',
  'Kha Equipment': 'Kharonso Equipment Shop',
  'Tar Equipment': 'Tariv Equipment Shop',
  'Tash Equipment': 'Tommaso Equipment Shop',
  'Var Equipment': 'Varnia Equipment Shop',
  'Str Equipment': 'Stronghelm Forge Equipment Shop',
  'Skog Equipment': 'Skoghorn Equipment Shop',
  'Odeck Equipment': 'Odeck Equipment Shop',
  'Burhum Equipment': 'Sage of the Desert Equipment Shop',
  'Warspike Equipment': 'House Alfonso Equipment Shop',
  'Wells Equipment': 'House Wells Equipment Shop',
  'WhiteMt Equipment': 'House Lanford Equipment Shop',
  'Anvil Equipment': 'House Serkis Equipment Shop',
  'Crimson Mountains Equipment': 'Crimson Mountains Equipment Shop',
  'Salt BlackMarket': 'Saltroad Camp Smuggler',
  'Housing General': 'Greymane Castle Consumables',
  'Dem 4 Fishing': 'Silvermoon Fishing Dock Vendor',
  'Camp General': 'Camp Consumables',
  'Crim Fishing': 'Crimson Desert Fishing Dock Vendor',
  'Camp Costume': 'Camp Tailor',
  'Camp Equipment': 'Camp Outfitter',
  'Greymane Equipment Shop': 'Greymane Castle Equipment Shop',
  'Housing Equipment': 'Greymane Castle Equipment Shop',
  'Housing Costume': "Greymane Castle Tailor's Shop",
  'Greymane Barber': "Greymane Castle Tailor's Shop",
  'Pai Costume': "Pailune Tailor's Shop",
  'Her Costume': 'Hernand Barber Shop',
  'Del Costume': 'Delesyia Equipment Shop',
  'Dem Costume': 'Demeniss Equipment Shop',
  'Cal Costume': 'Calphade Equipment Shop',
  'Var Costume': 'Varnia Equipment Shop',
  'Tar Costume': "Tariv Tailor's Shop",
  'DemZoo Costume': "Demeniss Wildlife Park Tailor's Shop",
  'Circus Costume': "House Thorel Tailor's Shop",
  'Her Tavern': "Stargazers' Tavern",
  'Cal Tavern': "Stargazers' Tavern",
  'Tash Tavern': "Stargazers' Tavern",
  'Kha Tavern': 'Scholastone Brewer',
  'Dem Tavern': 'Demeniss Tavern',
  'Del Church': 'Delesyia Church',
  'Pai Church': 'Pailune Church',
  'DemEast Church': 'Demeniss East Church',
  'DemWest Church': 'Demeniss West Church',
  'Var Tavern': 'Varnia Tavern',
  'Bei Tavern': 'Beighen Tavern',
  'BeeFarm Tavern': 'House Grace Tavern',
  'Her Harness': 'Hernand Saddlery',
  'Her2 Harness': 'Equinsher Saddlery',
  'Housing Grocery': 'Greymane Castle Cook',
  'Camp Accessory': 'Camp Craftsman',
  'Greymane Jeweler': 'Greymane Castle Lapidarist',
  'Housing Accessory': 'Greymane Castle Lapidarist',
  'Her Witch': "Witch's Workshop",
  'Camp Craftsman': 'Camp Craftsman',
  'Greymane Cook': 'Greymane Castle Cook',
  'Her Butcher': 'Hernand Butchery',
  'Vel Butcher': 'Vellua Butchery',
  'Dem Butcher': 'Demeniss Butchery',
  'Pai Butcher': 'Pailune Butchery',
  'Del Butcher': 'Delesyia Butchery',
  'Skog Butcher': 'Skoghorn Tribe Butchery',
  'Isvatu Butcher': 'Izvatu Fortress Butchery',
}

const CRAFT_STATION_EXPANSIONS: Record<string, string> = {
  'Cook WildFryingpan': 'Campfire Frying Pan',
  WitchCraft: "Witch's Workshop",
  'Cook WildPot': 'Cook Wild Pot',
  'Cook KukuPot': 'Cook Kuku Pot',
  WildPot: 'Wild Pot',
  KukuPot: 'Kuku Pot',
}

const SHOP_TOKEN =
  /(?:Equipment Shop|Equipment|Tailor's Shop|Provisioner's Shop|Fishing Dock|Consumables|BlackMarket|Grocer's Shop|Shop|Street Vendor|Provisioner|Smuggler|Merchant|Workshop|Witch|General|Fishing|Butchery|Nonghyeop|Grocery|Tavern|Costume|Accessory|Barber|Jeweler|Lapidarist|Craftsman|Cook|Saddlery|Harness|Furniture)$/i

const OWNER_SHORTHAND_RE =
  /^(?:Her|Dem|Cal|Pai|Del|Bei|Var|Skog|Odeck|Camp|Crim|Tar|Kha|Str|Vel|BeeFarm|Housing|Greymane)\s+(?:\d+\s+)?Owner$/i

export function isOwnerShorthandToken(token: string): boolean {
  const text = token.trim()
  if (OWNER_SHORTHAND_RE.test(text)) return true
  if (isNamedFarmOrApiaryOwner(text)) return false
  return /^\S+(?:\s+\S+)*\s+\d+\s+Owner$/i.test(text)
}

export function isNamedFarmOrApiaryOwner(token: string): boolean {
  return /(?:Farm|Apiary|Ranch)\s+Owner$/i.test(token.trim())
}

export function isRegionShortGeneralToken(token: string): boolean {
  return /^\S+(?:\s+\S+)?\s+General$/i.test(token.trim())
}

export function isGenericVendorRoleSeller(token: string): boolean {
  return /^(?:Butcher|Wanderer|Aegrin)$/i.test(token.trim())
}

/** NPC shop labels stored as the seller column (Greymane Equipment Shop, Camp Grocery, …). */
export function isCatalogShopRoleSeller(token: string): boolean {
  const text = token.trim()
  if (!text) return false
  if (/^(?:Greymane|Camp)\s+/i.test(text) && /Shop|Grocery|Cook|Outfitter|Provisioner|Jeweler|Furniture/i.test(text)) {
    return true
  }
  return false
}

export function normalizeVendorShop(shop: string): string {
  return expandShopLabel(shop, shop).trim().toLowerCase().replace(/\s+/g, ' ')
}

/** Normalized shop name match; blocks tiny substrings (e.g. "aris" inside "lapidarist"). */
export function vendorShopNamesMatch(normA: string, normB: string): boolean {
  if (normA === normB) return true
  const [short, long] = normA.length <= normB.length ? [normA, normB] : [normB, normA]
  if (short.length < 6) return false
  return long.includes(short)
}

export function expandCraftStation(station: string | null): string | null {
  if (!station) return station
  const trimmed = station.trim()
  return CRAFT_STATION_EXPANSIONS[trimmed] ?? trimmed
}

/** Strip requirement fragments and glued price tokens from a shop label. */
export function sanitizeShopDisplayName(shop: string): string {
  let text = shop.trim()
  if (!text) return text
  text = text.replace(/\s+\d+(?:\.\d+)?\s*$/i, '')
  text = text.replace(/\s+(?:After|Once you (?:have|know)|Until|While|Trust\s+\d+\s+with)\b[\s\S]*$/i, '')
  text = text.replace(/\s+Once you know\s+.+$/i, '')
  text = text.replace(/\|/g, ' ').replace(/\s+/g, ' ').trim()
  return text
}

export function expandShopLabel(shortLabel: string, fullHint?: string): string {
  const trimmed = sanitizeShopDisplayName(shortLabel)
  if (!trimmed) return trimmed
  if (SHOP_LABEL_EXPANSIONS[trimmed]) return SHOP_LABEL_EXPANSIONS[trimmed]
  if (fullHint && fullHint.length > trimmed.length && /shop|equipment|vendor/i.test(fullHint)) {
    return fullHint
  }
  if (/^(South|North|Desert)\s*\d+\s*StreetVendor$/i.test(trimmed)) {
    return expandStreetVendorShort(trimmed)
  }
  if (/^(Her|Dem|Cal|Pai|Del)\s+\d+\s+Owner$/i.test(trimmed) && fullHint && /Owner$/i.test(fullHint)) {
    return fullHint
  }
  if (/^(Her|Dem)\s+Owner$/i.test(trimmed) && fullHint && /Owner$/i.test(fullHint)) {
    return fullHint
  }
  if (/^Tavern\s*\(/i.test(trimmed)) return trimmed
  if (/^Tavern$/i.test(trimmed) && fullHint?.trim() && !/^tavern\b/i.test(fullHint.trim())) {
    return `Tavern (${fullHint.trim()})`
  }
  return trimmed
}

function looksLikeShopToken(token: string): boolean {
  const text = token.trim()
  if (!text || isBarePrice(text) || isProseToken(text)) return false
  if (isNamedFarmOrApiaryOwner(text)) return false
  if (/^Mirage Merchant$/i.test(text)) return false
  if (/^Vendor$/i.test(text)) return false
  if (isOwnerShorthandToken(text)) return true
  if (/Apiary Owner$/i.test(text)) return false
  if (/^(South|North|Desert)\s*\d+\s*StreetVendor$/i.test(text)) return true
  if (/^(Southern|Northern|Desert) Street Vendor$/i.test(text)) return true
  if (/^(Her|Dem|Cal|Pai|Del|Bei|Var|Skog|Odeck|Vellua|Camp|Crim)\s+.+/i.test(text)) return true
  return SHOP_TOKEN.test(text) || /^Southern Street Vendor|^Northern Street Vendor|^Desert Street Vendor/.test(text)
}

function expandStreetVendorShort(token: string): string {
  const match = token.trim().match(/^(South|North|Desert)\s*(\d+)\s*StreetVendor$/i)
  if (!match) return token
  const region =
    match[1] === 'South' ? 'Southern' : match[1] === 'North' ? 'Northern' : 'Desert'
  return `${region} Street Vendor #${match[2]}`
}

export const SOLD_BY_CONTEXT_TAGS = new Set([
  'Housing Furniture',
  'Housing General',
  'Housing Equipment',
  'Housing Accessory',
  'FlowerPot Artwork',
  'Housing Consumables',
  'Housing Cooking',
  'Airship',
  'Pet Costume',
  'PetCostume',
])

export function looksLikeSellerToken(token: string): boolean {
  const text = token.trim()
  if (!text || isBarePrice(text) || isProseToken(text)) return false
  if (isOwnerShorthandToken(text)) return false
  if (isNamedFarmOrApiaryOwner(text)) return true
  if (/^Mirage Merchant$/i.test(text)) return true
  if (/Apiary Owner$/i.test(text)) return true
  if (SOLD_BY_CONTEXT_TAGS.has(text)) return false
  if (/^Only at\b/i.test(text) || /^Once you have\b/i.test(text) || /^After\b/i.test(text)) return false
  if (/^Trust\s+\d+\s+with\b/i.test(text) || /^Once you know\b/i.test(text) || /^Until\b/i.test(text)) {
    return false
  }
  if (/furniture$/i.test(text) && !/shop/i.test(text)) return false
  if (looksLikeShopToken(text)) return false
  if (/^show all\b/i.test(text)) return false
  return /^[A-Z]/.test(text) && text.length <= 40
}

function isProseToken(token: string): boolean {
  const text = token.trim()
  if (SOLD_BY_CONTEXT_TAGS.has(text)) return true
  if (/^Every seller stocks it/i.test(text) || /^Until your bag is fully expanded$/i.test(text)) {
    return true
  }
  if (/^Only at\b/i.test(text) || /^Once you have\b/i.test(text) || /^After\b/i.test(text)) return true
  if (/^Trust\s+\d+\s+with\b/i.test(text) || /^Once you know\b/i.test(text) || /^Until\b/i.test(text)) {
    return true
  }
  if (/\bor\b/i.test(text) && /^Only at\b/i.test(text)) return true
  if (/^After\b/i.test(text) && text.includes('Until')) return true
  if (text.includes(' · ')) return true
  if (text.length > 90) return true
  if (/\.\s+\S/.test(text)) return true
  if (/[.!?]$/.test(text) && text.split(/\s+/).length > 5) return true
  return false
}

export interface VendorListingRow {
  seller: string
  shop: string
  priceText?: string
  priceLabel?: string
  requirement?: string
}

function priceIndexAfterOptionalRequirements(tokens: string[], start: number): number {
  let cursor = start
  while (cursor < tokens.length) {
    const text = (tokens[cursor] ?? '').trim()
    if (isBarePrice(text)) return cursor
    if (
      isProseToken(text) ||
      /^After\b|^Until\b|^While\b|^Once you\b|^Trust\s+\d+\s+with\b/i.test(text)
    ) {
      cursor += 1
      continue
    }
    return -1
  }
  return -1
}

function joinRequirementTokens(parts: string[]): string | undefined {
  const text = parts
    .map((part) => part.trim())
    .filter(Boolean)
    .join(' · ')
  return text || undefined
}

/** Seller name immediately followed by shop name and trailing copper/silver amount (no spaces). */
/** e.g. Pollengarth Apiary Owner Pollengarth Apiary Owner 20, with optional Trust line before price. */
export function parseSellerShopAfterRequirementLine(line: string): VendorListingRow[] {
  const trimmed = line.replace(/\s*Show all\s+\d+\s+vendors?\s*$/i, '').trim()
  if (!trimmed) return []
  const rows: VendorListingRow[] = []
  const pattern =
    /([A-Z][a-z]+)\s+((?:[A-Z][\w\s'’]+?)(?:Shop|Smuggler|Vendor|Consumables|Tailor|Barber|Lapidarist|Craftsman|Tavern))\s*((?:(?:After|Until|Once you (?:have|know))[\s\S]*?)?)\s*(\d+(?:\.\d+)?)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(trimmed))) {
    const seller = match[1]?.trim() ?? ''
    const shop = match[2]?.trim() ?? ''
    const requirement = match[3]?.trim() || undefined
    const priceText = match[4] ?? ''
    if (!seller || !shop || !isBarePrice(priceText)) continue
    if (/^(Street|Northern|Southern|Desert|Vendor|Shop)$/i.test(seller)) continue
    if (isBrokenStreetVendorParseRow({ seller, shop, priceText })) continue
    if (/^Vendor\s+/i.test(shop)) continue
    rows.push({ seller, shop, priceText, priceLabel: 'Buy from vendor', requirement })
  }
  const streetVendorReqPattern =
    /((?:Southern|Desert|Northern)\s+Street Vendor)\s+(After[\s\S]+?)(\d+(?:\.\d+)?)/g
  while ((match = streetVendorReqPattern.exec(trimmed))) {
    const shop = match[1]?.trim() ?? ''
    const requirement = match[2]?.trim() ?? ''
    const priceText = match[3] ?? ''
    if (!shop || !requirement || !isBarePrice(priceText)) continue
    rows.push({ seller: '', shop, priceText, priceLabel: 'Buy from vendor', requirement })
  }
  const doubleShopPattern = /((?:[A-Z][\w\s'’]+?Shop)\s+(?:[A-Z][\w\s'’]+?Shop))\s+(\d+(?:\.\d+)?)/g
  while ((match = doubleShopPattern.exec(trimmed))) {
    const shops = match[1]?.trim() ?? ''
    const priceText = match[2] ?? ''
    if (!shops || !isBarePrice(priceText)) continue
    const parts = shops.split(/\s+(?=[A-Z])/).map((part) => part.trim()).filter(Boolean)
    const shop = parts.sort((a, b) => b.length - a.length)[0] ?? shops
    rows.push({ seller: '', shop, priceText, priceLabel: 'Buy from vendor' })
  }
  return rows
}

export function parseDuplicateSellerSoldByLine(line: string): VendorListingRow[] {
  const trimmed = line.replace(/\s*Show all\s+\d+\s+vendors?\s*$/i, '').trim()
  if (!trimmed) return []
  const rows: VendorListingRow[] = []
  const pattern =
    /([A-Za-z][A-Za-z0-9\s'’]+?)\s+\1(?:\s+(Trust\s+\d+\s+with\s+[\w\s'’]+?))?\s+(\d+(?:\.\d+)?)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(trimmed))) {
    const seller = match[1]?.trim() ?? ''
    const priceText = match[3] ?? ''
    if (!seller || !isBarePrice(priceText)) continue
    rows.push({
      seller,
      shop: seller,
      priceText,
      priceLabel: 'Buy from vendor',
    })
  }
  return rows
}

export function parseMashedDuplicateSoldByToken(text: string): VendorListingRow | null {
  const trimmed = text.trim()
  const priceMatch = trimmed.match(/(\d+(?:\.\d+)?)$/)
  if (!priceMatch || priceMatch.index == null) return null
  const priceText = priceMatch[1] ?? ''
  if (!isBarePrice(priceText)) return null
  const head = trimmed.slice(0, priceMatch.index)
  const trustSplit = head.match(/^(.+?)\1(Trust\s+\d+\s+with\s+.+?)$/i)
  if (trustSplit?.[1]) {
    const seller = trustSplit[1].trim()
    if (!seller) return null
    return { seller, shop: seller, priceText, priceLabel: 'Buy from vendor' }
  }
  const half = head.length / 2
  if (half < 2 || head.length % 2 !== 0) return null
  const a = head.slice(0, half).trim()
  const b = head.slice(half).trim()
  if (a !== b || !a) return null
  return { seller: a, shop: a, priceText, priceLabel: 'Buy from vendor' }
}

export function isBrokenStreetVendorParseRow(row: VendorListingRow): boolean {
  if (row.seller.trim() === 'Street') return true
  if (/^Vendor\s+(?:Southern|Northern|Desert)\s+Street\s+Vendor/i.test(row.shop.trim())) return true
  return false
}

export function isMashedSoldBySpacedLine(line: string): boolean {
  return /Trust\s+\d+\s+with|After\s+Expanding|Once you have|Once you know/i.test(line)
}

export function isQuestRequirementProse(line: string): boolean {
  const text = line.trim()
  if (!text) return false
  if (/^Trust\s+\d+\s+with\b/i.test(text)) return true
  if (/^(?:After|Until|Once you|While)\b/.test(text)) return true
  if (/^After\b.+\bUntil\b/i.test(text)) return true
  return false
}

/** catalog_2 prose mashed without spaces: Street VendorSouthern Street VendorAfter … 34 */
export function parseGluedSellerShopRequirementLine(line: string): VendorListingRow[] {
  const trimmed = line.replace(/\s*Show all\s+\d+\s+vendors?\s*$/i, '').trim()
  if (!trimmed) return []
  const rows: VendorListingRow[] = []
  let match: RegExpExecArray | null
  const streetGlued =
    /Street Vendor\s*((?:Southern|Desert|Northern)\s+Street Vendor)\s*(After[\s\S]+?)(\d+(?:\.\d+)?)/gi
  while ((match = streetGlued.exec(trimmed))) {
    const shop = match[1]?.trim() ?? ''
    const requirement = match[2]?.trim() ?? ''
    const priceText = match[3] ?? ''
    if (!shop || !isBarePrice(priceText) || !requirement) continue
    rows.push({
      seller: '',
      shop,
      priceText,
      priceLabel: 'Buy from vendor',
      requirement,
    })
  }
  const sellerGlued =
    /([A-Z][a-z]+)\s*(Stargazers' Tavern|(?:Delesyia|Pailune|Demeniss|Varnia|Beighen)\s+Tavern)\s*(After[\s\S]+?)(\d+(?:\.\d+)?)/g
  while ((match = sellerGlued.exec(trimmed))) {
    const seller = match[1]?.trim() ?? ''
    const shop = match[2]?.trim() ?? ''
    const requirement = match[3]?.trim() ?? ''
    const priceText = match[4] ?? ''
    if (!shop || !isBarePrice(priceText) || !requirement) continue
    rows.push({ seller, shop, priceText, priceLabel: 'Buy from vendor', requirement })
  }
  return rows
}

export function isGluedPriceVendorRow(row: VendorListingRow): boolean {
  const shop = row.shop.trim()
  if (!shop) return false
  if (/^\d+(?:\.\d+)?\s/.test(shop)) return true
  if (/\bTrust\s+\d+\s+with\b/i.test(shop)) return true
  if (/\bAfter\s+Expanding\b/i.test(shop)) return true
  if (/\d+(?:\.\d+)?\s+[A-Z][a-z]+\s/.test(shop) && /(?:Shop|Barber|Tailor)/i.test(shop)) return true
  if (/\bSmuggler\s+\d+/i.test(shop) || /\d+\s+[A-Z][a-z]+\s+Smuggler/i.test(shop)) return true
  return false
}

/** Reject seller+shop splits that are fragments of another row's full shop name (e.g. Hernand + Barber Shop vs Dalt + Hernand Barber Shop). */
export function isFragmentaryVendorShopRow(
  row: VendorListingRow,
  others: VendorListingRow[],
): boolean {
  const seller = row.seller.trim()
  const shop = row.shop.trim()
  if (!seller || !shop) return false
  if (!/^(?:Barber Shop|Tailor's Shop|Equipment Shop|Provisioner's Shop)$/i.test(shop)) return false
  const shopNorm = normalizeVendorShop(shop)
  const copper = bareStoredPriceToCopper(row.priceText ?? '')
  return others.some((other) => {
    if (other === row) return false
    const otherCopper = bareStoredPriceToCopper(other.priceText ?? '')
    if (copper != null && otherCopper != null && copper !== otherCopper) return false
    const otherShop = normalizeVendorShop(other.shop)
    return otherShop.includes(shopNorm) && otherShop.length > shopNorm.length + 4
  })
}

export function parseSpacedSoldByLine(line: string): VendorListingRow[] {
  const trimmed = line.replace(/\s*Show all\s+\d+\s+vendors?\s*$/i, '').trim()
  if (!trimmed) return []
  if (isMashedSoldBySpacedLine(trimmed)) return []
  if (/Street Vendor\s+(?:Southern|Northern|Desert)\s+Street Vendor/i.test(trimmed)) return []
  if (!/Shop\s+\d+(?:\.\d+)?(?:\s|$)/i.test(trimmed)) return []
  const rows: VendorListingRow[] = []
  const pattern = /([A-Z][a-z]+)\s+((?:(?!\s+\d).)+)\s+(\d+(?:\.\d+)?)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(trimmed))) {
    const seller = match[1]?.trim() ?? ''
    let shop = match[2]?.trim() ?? ''
    const priceText = match[3] ?? ''
    if (!seller || !shop || !isBarePrice(priceText)) continue
    if (/^Shop$/i.test(shop.trim())) continue
    if (/^(?:Greymane|Camp)$/i.test(seller) && /Shop/i.test(shop)) continue
    const castleTailor = shop.match(/(Greymane Castle Tailor's Shop)$/i)
    if (castleTailor?.[1]) shop = castleTailor[1]
    const row = { seller, shop, priceText, priceLabel: 'Buy from vendor' as const }
    if (isBrokenStreetVendorParseRow(row)) continue
    if (isGenericVendorRoleSeller(seller)) {
      rows.push({ seller: '', shop, priceText, priceLabel: 'Buy from vendor' })
      continue
    }
    rows.push(row)
  }
  return rows
}

export function peelRequirementFromShopLabel(shop: string): { shop: string; requirement?: string } {
  const text = shop.trim()
  if (!text) return { shop: '' }
  const patterns = [
    /^(.*?)(Once you have[\s\S]+)$/i,
    /^(.*?)(Once you know[\s\S]+)$/i,
    /^(.*?)(Until you[\s\S]+)$/i,
    /^(.*?)(After[\s\S]+)$/i,
    /^(.*?)(While[\s\S]+)$/i,
    /^(.*?)(Trust\s+\d+\s+with[\s\S]+)$/i,
    /^(.*?)(Knowledge required)$/i,
  ]
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match?.[1]?.trim() && match[2]?.trim() && match[1].trim().length >= 3) {
      return { shop: match[1].trim(), requirement: match[2].trim() }
    }
  }
  return { shop: text }
}

export function parseMashedSoldByToken(text: string): VendorListingRow | null {
  const trimmed = text.trim()
  const match = trimmed.match(/^([A-Z][a-z]+)([A-Z].+?)(\d+(?:\.\d+)?)$/)
  if (!match?.[1] || !match[2] || !match[3]) return null
  if (!isBarePrice(match[3])) return null
  const peeled = peelRequirementFromShopLabel(match[2])
  return {
    seller: match[1],
    shop: peeled.shop,
    priceText: match[3],
    priceLabel: 'Buy from vendor',
    requirement: peeled.requirement,
  }
}

export function parseMashedRecoverableLink(text: string): VendorListingRow | null {
  const trimmed = text.trim()
  const priceMatch = trimmed.match(/(\d+(?:\.\d+)?)$/)
  if (!priceMatch || priceMatch.index == null) return null
  const head = trimmed.slice(0, priceMatch.index).trim()
  const priceText = priceMatch[1]
  if (head.endsWith('Equipment Shop')) {
    let seller = head.slice(0, -'Equipment Shop'.length).trim()
    let shop = 'Equipment Shop'
    const mashed = seller.match(/^([A-Z][a-z]+)([A-Z].+)$/)
    if (mashed) {
      seller = mashed[1] ?? seller
      const tail = mashed[2] ?? ''
      shop = tail === 'Equipment' ? 'Equipment Shop' : `${tail} Equipment Shop`
    }
    if (seller && shop) {
      return { seller, shop, priceText }
    }
  }
  const suffixes = [" Tailor's Shop", ' Equipment Shop', ' Shop']
  for (const suffix of suffixes) {
    const at = head.lastIndexOf(suffix)
    if (at <= 0) continue
    const shop = head.slice(at).trim()
    let seller = head.slice(0, at).trim()
    if (!seller || !shop) continue
    const mashed = seller.match(/^([A-Z][a-z]+)([A-Z].+)$/)
    if (mashed && suffix === ' Equipment Shop') {
      seller = mashed[1] ?? seller
      const shopName = `${mashed[2] ?? ''}${suffix}`.trim()
      return { seller, shop: shopName, priceText }
    }
    return { seller, shop, priceText }
  }
  return null
}

export function pairVendorTokens(tokens: string[]): { lines: string[]; vendors: VendorListingRow[] } {
  const lines: string[] = []
  const vendors: VendorListingRow[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    const afterNext = tokens[index + 2] ?? ''
    if (
      /^(Southern|Northern|Desert) Street Vendor$/i.test(token.trim()) &&
      /Street Vendor #/i.test(next.trim()) &&
      isBarePrice(afterNext)
    ) {
      vendors.push({
        seller: '',
        shop: next.trim(),
        priceText: afterNext,
        priceLabel: 'Buy from vendor',
      })
      index += 3
      continue
    }
    if (/^(?:Southern|Northern|Desert)\s+Street Vendor$/i.test(token.trim())) {
      const priceIndex = isBarePrice(next)
        ? index + 1
        : priceIndexAfterOptionalRequirements(tokens, index + 1)
      if (priceIndex >= 0 && isBarePrice(tokens[priceIndex] ?? '')) {
        vendors.push({
          seller: '',
          shop: expandStreetVendorShort(token.trim()) || token.trim(),
          priceText: tokens[priceIndex] ?? '',
          priceLabel: 'Buy from vendor',
          requirement: joinRequirementTokens(tokens.slice(index + 1, priceIndex)),
        })
        index = priceIndex + 1
        continue
      }
    }
    if (/^Street Vendor$/i.test(token.trim())) {
      const nextTrim = next.trim()
      if (/^(Southern|Northern|Desert) Street Vendor$/i.test(nextTrim)) {
        const priceIndex =
          isBarePrice(afterNext) ? index + 2 : priceIndexAfterOptionalRequirements(tokens, index + 2)
        if (priceIndex >= 0 && isBarePrice(tokens[priceIndex] ?? '')) {
          vendors.push({
            seller: '',
            shop: nextTrim,
            priceText: tokens[priceIndex] ?? '',
            priceLabel: 'Buy from vendor',
            requirement: joinRequirementTokens(tokens.slice(index + 2, priceIndex)),
          })
          index = priceIndex + 1
          continue
        }
      }
      if (/^(South|North|Desert)\s*\d+\s*StreetVendor$/i.test(nextTrim)) {
        const priceIndex =
          isBarePrice(afterNext) ? index + 2 : priceIndexAfterOptionalRequirements(tokens, index + 2)
        if (priceIndex >= 0 && isBarePrice(tokens[priceIndex] ?? '')) {
          vendors.push({
            seller: '',
            shop: expandStreetVendorShort(nextTrim),
            priceText: tokens[priceIndex] ?? '',
            priceLabel: 'Buy from vendor',
            requirement: joinRequirementTokens(tokens.slice(index + 2, priceIndex)),
          })
          index = priceIndex + 1
          continue
        }
      }
    }
    if (isNamedFarmOrApiaryOwner(token)) {
      vendors.push({ seller: token.trim(), shop: '' })
      index += 1
      continue
    }
    if (isOwnerShorthandToken(token.trim())) {
      vendors.push({ seller: token.trim(), shop: '' })
      index += 1
      continue
    }
    const barePriceText = String(token ?? '').trim()
    if (isBarePrice(barePriceText)) {
      const prior = String(tokens[index - 1] ?? '').trim()
      let requirement: string | undefined
      if (prior && isProseToken(prior)) requirement = prior
      const lastVendor = vendors[vendors.length - 1]
      if (lastVendor && !lastVendor.priceText) {
        lastVendor.priceText = barePriceText
        lastVendor.priceLabel = 'Buy from vendor'
        if (requirement && !lastVendor.requirement) lastVendor.requirement = requirement
        index += 1
        continue
      }
    }
    if (isProseToken(token) || token === ',' || /^[a-z]/.test(token)) {
      lines.push(token)
      index += 1
      continue
    }
    const contextTag = (tokens[index + 1] ?? '').trim()
    const priceAfterContext = tokens[index + 2] ?? ''
    if (
      /Merchant$/i.test(token.trim()) &&
      SOLD_BY_CONTEXT_TAGS.has(contextTag) &&
      isBarePrice(priceAfterContext)
    ) {
      vendors.push({
        seller: token.trim(),
        shop: contextTag,
        priceText: priceAfterContext,
        priceLabel: 'Buy from vendor',
      })
      index += 3
      continue
    }
    const nextContextTag = next.trim()
    if (
      isCatalogShopRoleSeller(token) &&
      (SOLD_BY_CONTEXT_TAGS.has(nextContextTag) || (looksLikeShopToken(next) && !isBarePrice(next)))
    ) {
      vendors.push({
        seller: token.trim(),
        shop: expandShopLabel(nextContextTag, token.trim()),
      })
      index += 2
      continue
    }
    if (
      /^[A-Z]/.test(token.trim()) &&
      SOLD_BY_CONTEXT_TAGS.has(nextContextTag) &&
      /(?:Jeweler|Craftsman|Cook|Tavern|Accessory)$/i.test(token.trim())
    ) {
      vendors.push({
        seller: token.trim(),
        shop: expandShopLabel(nextContextTag, token.trim()),
      })
      index += 2
      continue
    }
    if (/^Sky Galleon Vargon Merchant$/i.test(token.trim())) {
      const prev = (tokens[index - 1] ?? '').trim()
      const prev2 = (tokens[index - 2] ?? '').trim()
      let seller = ''
      if (prev && prev === prev2 && looksLikeSellerToken(prev)) seller = prev
      else if (looksLikeSellerToken(prev) && !looksLikeShopToken(prev)) seller = prev
      vendors.push({ seller, shop: 'Sky Galleon Vargon Merchant' })
      index += 1
      if ((tokens[index] ?? '').trim() === 'Airship') index += 1
      continue
    }
    if (looksLikeSellerToken(token) && token === next && !isBarePrice(tokens[index + 2] ?? '')) {
      index += 1
      continue
    }
    if (looksLikeSellerToken(token) && token === next && isBarePrice(tokens[index + 2] ?? '')) {
      vendors.push({
        seller: token,
        shop: expandShopLabel(token, token),
        priceText: tokens[index + 2] ?? '',
        priceLabel: 'Buy from vendor',
      })
      index += 3
      continue
    }
    if (
      looksLikeSellerToken(token) &&
      looksLikeShopToken(next) &&
      !isNamedFarmOrApiaryOwner(token) &&
      !isNamedFarmOrApiaryOwner(next) &&
      !isOwnerShorthandToken(token) &&
      !isOwnerShorthandToken(next)
    ) {
      let priceIndex = index + 2
      if (!isBarePrice(tokens[priceIndex] ?? '')) {
        const scanned = priceIndexAfterOptionalRequirements(tokens, index + 2)
        if (scanned >= 0) priceIndex = scanned
      }
      if (isBarePrice(tokens[priceIndex] ?? '')) {
        vendors.push({
          seller: token,
          shop: expandShopLabel(next, next),
          priceText: tokens[priceIndex] ?? '',
          priceLabel: 'Buy from vendor',
          requirement: joinRequirementTokens(tokens.slice(index + 2, priceIndex)),
        })
        index = priceIndex + 1
        continue
      }
      vendors.push({
        seller: token,
        shop: expandShopLabel(next),
      })
      index += 2
      continue
    }
    if (looksLikeSellerToken(token) && isBarePrice(next)) {
      vendors.push({
        seller: token,
        shop: '',
        priceText: next,
        priceLabel: 'Buy from vendor',
      })
      index += 2
      continue
    }
    if (
      looksLikeSellerToken(token) &&
      next &&
      !looksLikeShopToken(next) &&
      !isBarePrice(next) &&
      !isProseToken(next)
    ) {
      const shop = expandShopLabel(next, next)
      vendors.push({
        seller: token,
        shop: /^.+\s+Owner$/i.test(next) && /Owner$/i.test(shop) ? token : shop,
      })
      index += 2
      continue
    }
    if (looksLikeSellerToken(token)) {
      vendors.push({ seller: token, shop: '' })
      index += 1
      continue
    }
    lines.push(token)
    index += 1
  }
  return { lines, vendors }
}

export interface CraftingAlternativeGroup {
  quantityText: string
  groupName: string
  optionNames: string[]
}

export interface CraftingRecipeView {
  introLines: string[]
  station: string | null
  materials: string[]
  alternativeGroups: CraftingAlternativeGroup[]
}

export function presentCraftingRecipeView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Crafted at' && tokens[index] !== 'Materials') {
    if (tokens[index]) introLines.push(tokens[index] ?? '')
    index += 1
  }
  if (tokens[index] === 'Crafted at' && tokens[index + 1]) {
    station = expandCraftStation(tokens[index + 1] ?? null)
    index += 2
  }
  if (tokens[index] === 'Materials') index += 1
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    if (token === 'Any') {
      const qty = tokens[index + 1] ?? ''
      const group = tokens[index + 2] ?? ''
      const options = tokens[index + 3] ?? ''
      alternativeGroups.push({
        quantityText: qty,
        groupName: group,
        optionNames: options
          ? options
              .split(',')
              .map((name) => name.trim())
              .filter(Boolean)
          : [],
      })
      index += 4
      continue
    }
    const qty = token
    const name = tokens[index + 1] ?? ''
    if (/^\d+$/.test(qty) && name) {
      materials.push(`${qty} × ${name}`)
      index += 2
      continue
    }
    if (
      (token === 'Required to Learn' || token === 'Required Blueprint' || token === 'Crafting Station') &&
      name &&
      !/^\d+$/.test(name)
    ) {
      introLines.push(`${token}: ${name}`)
      index += 2
      continue
    }
    if (token) introLines.push(token)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}

/** Table-style blocks (name / xQty / — columns). */
export function presentCraftingTableView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Materials') {
    const token = tokens[index] ?? ''
    if (token && token !== 'Qty' && token !== 'Alternatives') introLines.push(token)
    index += 1
  }
  if (tokens[index] === 'Materials') index += 1
  while (tokens[index] === 'Qty' || tokens[index] === 'Alternatives') index += 1
  while (index < tokens.length) {
    const name = tokens[index] ?? ''
    const qty = tokens[index + 1] ?? ''
    const dash = tokens[index + 2] ?? ''
    if (name && /^x\d+$/i.test(qty) && dash === '—') {
      materials.push(`${qty.slice(1)} × ${name}`)
      index += 3
      continue
    }
    if (/^x\d+$/i.test(name) && tokens[index - 1]) {
      materials.push(`${name.slice(1)} × ${tokens[index - 1]}`)
      index += 1
      continue
    }
    if (name === 'Cooking Griddle' || name === 'Grindstone' || /Griddle|Smith|Plate/i.test(name)) {
      station = name
      index += 1
      continue
    }
    if (name && name !== '—') introLines.push(name)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}

/** Secondary catalog blocks titled "Crafting" (materials with x10 quantities, station list). */
export function presentCraftingGuideView(tokens: string[]): CraftingRecipeView {
  const introLines: string[] = []
  const materials: string[] = []
  const alternativeGroups: CraftingAlternativeGroup[] = []
  let station: string | null = null
  let index = 0
  while (index < tokens.length && tokens[index] !== 'Materials') {
    const left = tokens[index] ?? ''
    const right = tokens[index + 1] ?? ''
    if (left === 'Required Blueprint' && right) {
      introLines.push(`${left}: ${right}`)
      index += 2
      continue
    }
    if (left) introLines.push(left)
    index += 1
  }
  if (tokens[index] === 'Materials') index += 1
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    if (token === 'Crafting Station') {
      station = next || station
      index += 2
      continue
    }
    if (/^x\d+$/i.test(next) && token) {
      materials.push(`${next.slice(1)} × ${token}`)
      index += 2
      continue
    }
    if (/^\d+\s+locations?$/i.test(token)) {
      introLines.push(token)
      index += 1
      continue
    }
    if (token) introLines.push(token)
    index += 1
  }
  return { introLines, station, materials, alternativeGroups }
}