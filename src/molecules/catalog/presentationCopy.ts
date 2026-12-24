import { titleCase } from './categoryLabels.ts'
import { displayUserFacingLabel } from './internalCodeLabel.ts'
import { trimNumber } from './metricFormat.ts'
import { expandCraftStation, expandShopLabel } from './vendorPresentation.ts'

/** Integer counts in UI copy (non-price). */
export function formatIntegerForDisplay(value: number): string {
  if (!Number.isFinite(value)) return String(value)
  return Math.trunc(value).toLocaleString('en-US')
}

const SHIP_STAT_LABELS: Record<string, string> = {
  movespeedlevel_ship: 'Movement Speed Level',
  rotationlevel_ship: 'Rotation Level',
  acclevel_ship: 'Acceleration Level',
}

const GLUED_STATION_LABELS: Record<string, string> = {
  witchcraft: "Witch's Workshop",
  wildpot: 'Wild Pot',
  kukupot: 'Kuku Pot',
  petcostume: 'Pet Costume',
}

const GLUED_SHOP_LABELS: Record<string, string> = {
  saltblackmarket: 'Saltroad Camp Smuggler',
  pinballexchangeshop: 'Pinball Exchange Shop',
  merchantmysteriousshop: 'Mysterious Merchant Shop',
  flowerpotartwork: 'Flower Pot Artwork',
  demcastlecontribution: 'Demeniss Castle Contribution',
}

const SKILL_PHRASE_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bAbyssGear\b/g, 'Abyss Gear'],
  [/\bPhantomStab\b/g, 'Phantom Stab'],
  [/\bCresecentAura\b/g, 'Crescent Aura'],
  [/\bSwordMastery\b/g, 'Sword Mastery'],
  [/\bUnArmedMastery\b/g, 'Unarmed Mastery'],
  [/\bRollCancel\b/g, 'Roll Cancel'],
  [/\bJustEvade\b/g, 'Just Evade'],
  [/\bDeadEyes\b/g, 'Dead Eyes'],
  [/\bDoubleKick\b/g, 'Double Kick'],
  [/\bDropKick\b/g, 'Drop Kick'],
]

function humanizeInternalCamelTokens(text: string): string {
  return text.replace(/\b[A-Za-z]*[a-z][A-Z][A-Za-z0-9]*\b/g, (word) => {
    const replaced = SKILL_PHRASE_REPLACEMENTS.reduce(
      (current, [pattern, value]) => current.replace(pattern, value),
      word,
    )
    if (replaced !== word) return replaced
    if (word.length < 5) return word
    return titleCase(splitCamelCaseWords(word))
  })
}

const SKILL_COOLDOWN_TRIPLE =
  /^([\d,]+),([\d,]+),([\d,]+)s$/i

/**
 * Skill sections store cooldown as three identical comma-separated integers plus a trailing s.
 * Values are milliseconds (e.g. 5000 → 5 s, 1800000 → 1,800 s); 0,0,0s means no cooldown.
 */
export function formatSkillCooldownStored(text: string): string {
  const trimmed = text.trim()
  const match = trimmed.match(SKILL_COOLDOWN_TRIPLE)
  if (!match?.[1] || !match[2] || !match[3]) return trimmed
  const parts = [match[1], match[2], match[3]].map((part) =>
    Number(part.replaceAll(',', '')),
  )
  if (parts.some((value) => !Number.isFinite(value))) return trimmed
  if (parts[0] !== parts[1] || parts[1] !== parts[2]) return trimmed
  const milliseconds = parts[0]!
  if (milliseconds === 0) return '0 s'
  if (milliseconds % 1000 !== 0) return `${trimNumber(milliseconds)} ms`
  return `${trimNumber(milliseconds / 1000)} s`
}

/** Strip thousands commas from coin price amount text only (1,510 → 1510). */
export function stripThousandsCommasFromPriceAmount(text: string): string {
  return text.replace(/(\d{1,3}(?:,\d{3})+)(?!\d)/g, (match) => match.replaceAll(',', ''))
}

export function splitCamelCaseWords(text: string): string {
  return text
    .replaceAll('_', ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim()
}

function lookupGluedLabel(key: string): string | null {
  const compact = key.trim().toLowerCase().replace(/\s+/g, '')
  if (GLUED_STATION_LABELS[compact]) return GLUED_STATION_LABELS[compact]!
  if (GLUED_SHOP_LABELS[compact]) return GLUED_SHOP_LABELS[compact]!
  return null
}

export function humanizeStoredStatLabel(raw: string): string {
  const text = raw.trim()
  if (!text) return text
  const shipKey = text.toLowerCase()
  if (SHIP_STAT_LABELS[shipKey]) return SHIP_STAT_LABELS[shipKey]!
  if (/level_ship$/i.test(text)) {
    const base = text.replace(/level_ship$/i, '')
    const spaced = splitCamelCaseWords(base)
    return spaced ? `${spaced} Level` : displayUserFacingLabel(text)
  }
  if (looksLikeInternalMetricKey(text)) return titleCase(splitCamelCaseWords(text))
  return displayUserFacingLabel(text)
}

export function looksLikeInternalMetricKey(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed || trimmed.includes(' ')) return false
  if (/level_ship$/i.test(trimmed)) return true
  if (/_[a-z0-9]/i.test(trimmed)) return true
  return /[a-z][A-Z]/.test(trimmed) && !/^[A-Z][a-z]+ [A-Z]/.test(trimmed)
}

const STORE_REQUIREMENT_TAIL =
  /(Knowledge required|Need to expand camp|(?:\d+\s+)?Trust required|Trust\s+\d+\s+required|(?:Outfit )?Supply Contract required|Quest completion required)$/i

export function peelMerchantStoreRequirement(store: string): { shop: string; requirement?: string } {
  let text = store.trim()
  if (!text) return { shop: '' }
  const gluedContract = text.match(/^(.*?Shop)([A-Z].+required)$/i)
  if (gluedContract?.[1]?.trim() && gluedContract[2]?.trim()) {
    return {
      shop: humanizeMerchantStoreName(gluedContract[1].trim()),
      requirement: gluedContract[2].trim(),
    }
  }
  const gluedFishing = text.match(/^(.*?Fishing Shop)(Quest completion required)$/i)
  if (gluedFishing?.[1] && gluedFishing[2]) {
    return { shop: gluedFishing[1].trim(), requirement: gluedFishing[2] }
  }
  const tail = text.match(STORE_REQUIREMENT_TAIL)
  if (tail?.[1] && tail.index != null && tail.index > 0) {
    return {
      shop: humanizeMerchantStoreName(text.slice(0, tail.index).trim()),
      requirement: tail[1].trim(),
    }
  }
  if (/Camp Quartermaster[A-Z]/.test(text)) {
    const match = text.match(/^Camp Quartermaster([A-Za-z]+) Equipment$/i)
    if (match?.[1]) {
      return { shop: `Camp Quartermaster · ${match[1]} Equipment` }
    }
  }
  if (/Quartermaster(?=[A-Z])/.test(text)) {
    const split = text.replace(/Quartermaster(?=[A-Z])/, 'Quartermaster ')
    const need = split.match(/\s+(Need to expand camp)$/i)
    if (need?.[1] && need.index != null) {
      return {
        shop: humanizeMerchantStoreName(split.slice(0, need.index).trim()),
        requirement: need[1].trim(),
      }
    }
    return { shop: humanizeMerchantStoreName(split) }
  }
  return { shop: humanizeMerchantStoreName(text) }
}

export function humanizeMerchantStoreName(raw: string): string {
  let text = raw.trim()
  if (!text) return text
  const quartermaster = text.match(/^Camp Quartermaster([A-Za-z]+) Equipment$/i)
  if (quartermaster?.[1]) {
    return `Camp Quartermaster · ${quartermaster[1]} Equipment`
  }
  const glued = lookupGluedLabel(text)
  if (glued) return glued
  if (/^Shop[A-Z]/.test(text)) {
    const suffix = text.slice(4)
    if (suffix === 'Quest') return 'Quest shop'
    const regionShort: Record<string, string> = {
      Demeniss: 'Dem Equipment',
      Hernand: 'Her Equipment',
      Pailune: 'Pai Equipment',
      Calphade: 'Cal Equipment',
      Varnia: 'Var Equipment',
      Tariv: 'Tar Equipment',
      Delesyia: 'Del Equipment',
    }
    const shortKey = regionShort[suffix]
    if (shortKey) {
      const expanded = expandShopLabel(shortKey, text)
      if (expanded) return expanded
    }
    return `Shop ${splitCamelCaseWords(suffix)}`
  }
  if (/^(?:Shop|Quartermaster)([A-Z])/.test(text)) {
    text = text.replace(/^(Shop|Quartermaster)(?=[A-Z])/, '$1 ')
  }
  const expanded = expandShopLabel(text, text)
  if (expanded !== text) return expanded
  if (/[a-z][A-Z]/.test(text) && !text.includes(' ')) {
    return titleCase(splitCamelCaseWords(text))
  }
  return text
}

export function humanizeCraftStationLabel(station: string): string {
  const expanded = expandCraftStation(station)
  if (expanded && expanded !== station.trim()) return expanded
  const text = station.trim()
  const glued = lookupGluedLabel(text)
  if (glued) return glued
  if (/^[A-Z][a-z]+[A-Z]/.test(text)) return titleCase(splitCamelCaseWords(text))
  return text
}

/** Seller column: keep shop-role NPC labels instead of expanding to the castle shop name. */
export function humanizeVendorSellerToken(raw: string): string {
  const text = raw.trim()
  if (!text) return text
  if (/^(?:Greymane|Camp)\s+/i.test(text) && /Shop|Grocery|Cook|Outfitter|Provisioner|Jeweler|Furniture/i.test(text)) {
    return text.replace(/BlackMarket$/i, ' Black Market').replace(/TradeManager$/i, ' Trade Manager')
  }
  return humanizeVendorDisplayToken(text)
}

export function humanizeVendorDisplayToken(raw: string): string {
  const text = raw.trim()
  if (!text) return text
  if (/^Por PetCostume$/i.test(text)) return 'Pet Costume'
  if (/^DemCathedral Contribution$/i.test(text)) return 'Demeniss Cathedral Contribution'
  if (/TradeManager$/i.test(text)) return text.replace(/TradeManager$/i, 'Trade Manager')
  if (/BlackMarket$/i.test(text)) return text.replace(/BlackMarket$/i, 'Black Market')
  if (/HandCannon$/i.test(text)) return text.replace(/HandCannon$/i, 'Hand Cannon')
  if (/ExchangeShop$/i.test(text)) return text.replace(/ExchangeShop$/i, 'Exchange Shop')
  const glued = lookupGluedLabel(text)
  if (glued) return glued
  const expanded = expandShopLabel(text, text)
  if (expanded !== text) return expanded
  if (isTradeManagerGlue(text)) return 'Stone Trade Manager'
  if (text === 'PetCostume') return 'Pet Costume'
  if (/[a-z][A-Z]/.test(text) && !text.includes(' ')) {
    return titleCase(splitCamelCaseWords(text))
  }
  return displayUserFacingLabel(text)
}

function isTradeManagerGlue(text: string): boolean {
  return /^Stone TradeManager$/i.test(text) || /^StoneTradeManager$/i.test(text)
}

export function humanizeSkillCopy(text: string): string {
  let out = text
  for (const [pattern, replacement] of SKILL_PHRASE_REPLACEMENTS) {
    out = out.replace(pattern, replacement)
  }
  out = out.replace(/\[([^\]]+)\]/g, (_, inner: string) => `[${humanizeBracketSkill(inner)}]`)
  return humanizeInternalCamelTokens(out)
}

function humanizeBracketSkill(inner: string): string {
  const level = inner.match(/^(.+?)\s+Lv\.?\s*(\d+(?:\.\d+)?)$/i)
  if (level?.[1]) {
    return `${humanizeSkillName(level[1])} Lv. ${level[2]}`
  }
  return humanizeSkillName(inner)
}

function humanizeSkillName(name: string): string {
  let text = name.trim()
  for (const [pattern, replacement] of SKILL_PHRASE_REPLACEMENTS) {
    text = text.replace(pattern, replacement)
  }
  if (/[a-z][A-Z]/.test(text)) return titleCase(splitCamelCaseWords(text))
  return text
}

/** Final pass for any user-visible string from section presentation. */
export function formatUserFacingCopy(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  if (/level_ship$/i.test(trimmed)) return humanizeStoredStatLabel(trimmed)
  let out = trimmed
  if (/skill|mastery|roll cancel|abyss gear/i.test(out) || /\[.+\]/.test(out) || /\bAbyssGear\b/.test(out)) {
    out = humanizeSkillCopy(out)
  }
  if (/^Crafted at\s+/i.test(out)) {
    const station = out.replace(/^Crafted at\s+/i, '')
    return `Crafted at ${humanizeCraftStationLabel(station)}`
  }
  if (out.startsWith('Store ')) {
    const peeled = peelMerchantStoreRequirement(out.slice(6))
    if (peeled.requirement) return `Store ${peeled.shop} — ${peeled.requirement}`
    return `Store ${peeled.shop}`
  }
  if (STORE_REQUIREMENT_TAIL.test(out)) {
    const peeled = peelMerchantStoreRequirement(out)
    if (peeled.requirement) return `${peeled.shop} — ${peeled.requirement}`
    return peeled.shop
  }
  if (/[a-z][A-Z]/.test(out)) {
    out = humanizeInternalCamelTokens(out)
  }
  if (/\b(?:Skill|Mastery|Abyss|Required|Press)\b/i.test(out)) {
    out = humanizeSkillCopy(out)
  }
  return out
}

export const PRESENTATION_QUALITY_ISSUES = {
  snakeOrCatalog: /\b(?:[a-z][a-z0-9]*(?:_[a-z0-9]+)+|catalog_\d+)\b/i,
  levelShip: /Level_Ship/i,
  camelGluedToken: /[a-z][A-Z][a-zA-Z]/,
  mashedVendorNoSpace: /^[A-Z][a-z]+[A-Z][A-Za-z'’]+?\d+(?:\.\d+)?$/,
  skillCooldownTriple: /^\d[\d,]*,\d[\d,]*,\d[\d,]*s$/i,
} as const

/** Effect rows that repeat the same category suffix twice, e.g. "Ancient Wrath (Skill) (Skill)". */
export function effectLineHasDuplicateCategorySuffix(text: string): boolean {
  const match = text.trim().match(/\(([^)]+)\)\s*\(([^)]+)\)\s*$/)
  if (!match?.[1] || !match[2]) return false
  return match[1].trim().toLowerCase() === match[2].trim().toLowerCase()
}

export function presentationCopyHasQualityIssue(text: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (PRESENTATION_QUALITY_ISSUES.skillCooldownTriple.test(trimmed)) return true
  if (effectLineHasDuplicateCategorySuffix(trimmed)) return true
  if (PRESENTATION_QUALITY_ISSUES.snakeOrCatalog.test(trimmed)) return true
  if (PRESENTATION_QUALITY_ISSUES.levelShip.test(trimmed)) return true
  if (PRESENTATION_QUALITY_ISSUES.mashedVendorNoSpace.test(trimmed)) return true
  if (PRESENTATION_QUALITY_ISSUES.camelGluedToken.test(trimmed)) {
    if (looksLikeInternalMetricKey(trimmed)) return true
    if (/Shop[A-Z]|Quartermaster[A-Z]|Crafted at [A-Z][a-z]+[A-Z]/.test(trimmed)) return true
    if (/(?:Costume|TradeManager|BlackMarket|ExchangeShop|Contribution|HandCannon)$/.test(trimmed)) {
      return true
    }
  }
  return false
}