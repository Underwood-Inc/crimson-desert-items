import { bareStoredPriceToCopper } from './craftingCost.ts'
import {
  formatUserFacingCopy,
  humanizeStoredStatLabel,
  humanizeVendorDisplayToken,
  peelMerchantStoreRequirement,
} from './presentationCopy.ts'
import type { SectionChip, SectionEntry, SectionPresentation } from './sectionView.ts'
import { normalizeVendorShop, parseMashedRecoverableLink, parseMashedSoldByToken } from './vendorPresentation.ts'

function polishChip(chip: SectionChip): SectionChip {
  let value = formatUserFacingCopy(chip.value)
  let stored = formatUserFacingCopy(chip.stored)
  if (chip.label === 'Store') {
    const peeled = peelMerchantStoreRequirement(chip.value)
    value = peeled.shop
    stored = peeled.requirement ? `Store ${peeled.shop} — ${peeled.requirement}` : `Store ${peeled.shop}`
  }
  return {
    ...chip,
    label: chip.label === 'Store' ? chip.label : humanizeStoredStatLabel(chip.label),
    value,
    stored,
  }
}

function polishVendorEntry(entry: Extract<SectionEntry, { kind: 'vendor' }>) {
  const seller = humanizeVendorDisplayToken(entry.seller)
  const shop = humanizeVendorDisplayToken(entry.shop)
  const requirement = entry.requirement ? formatUserFacingCopy(entry.requirement) : entry.requirement
  return { ...entry, seller, shop, requirement }
}

function decimalPriceToCopper(priceText: string): number | null {
  const bare = bareStoredPriceToCopper(priceText)
  if (bare != null) return bare
  const numeric = Number(priceText)
  if (!Number.isFinite(numeric)) return null
  if (numeric < 100 && String(priceText).includes('.')) return Math.round(numeric * 100)
  return Math.round(numeric)
}

function vendorCoversMashedLine(
  vendors: Extract<SectionEntry, { kind: 'vendor' }>[],
  line: string,
): boolean {
  const parsed =
    parseMashedSoldByToken(line) ??
    parseMashedRecoverableLink(line) ??
    null
  if (!parsed) return false
  const peeled = peelMerchantStoreRequirement(parsed.shop)
  const copper = decimalPriceToCopper(parsed.priceText)
  const sellerKey = parsed.seller.trim().toLowerCase()
  const shopKey = normalizeVendorShop(peeled.shop)
  return vendors.some((row) => {
    if (sellerKey && row.seller.trim().toLowerCase() !== sellerKey) return false
    const rowShop = normalizeVendorShop(row.shop)
    if (shopKey && rowShop !== shopKey && !rowShop.includes(shopKey) && !shopKey.includes(rowShop)) return false
    if (copper != null) {
      const rowCoppers = [
        ...(row.prices ?? []).map((price) => price.copper),
        ...(row.priceCopper != null ? [row.priceCopper] : []),
      ]
      if (rowCoppers.length > 0 && !rowCoppers.includes(copper)) return false
    }
    const requirement = parsed.requirement?.trim() ?? peeled.requirement?.trim()
    if (requirement && row.requirement && !row.requirement.includes(requirement)) return false
  return true
  })
}

function isRedundantVendorRow(row: Extract<SectionEntry, { kind: 'vendor' }>): boolean {
  const shop = row.shop.trim()
  if (!shop) return false
  if (/^Por PetCostume$/i.test(shop) && (row.prices?.length ?? 0) === 0) return true
  if (/petcostume$/i.test(shop) && !row.seller.trim() && (row.prices?.length ?? 0) === 0) return true
  return false
}

function polishEntries(entries: SectionEntry[]): SectionEntry[] {
  const vendors = entries.filter((entry): entry is Extract<SectionEntry, { kind: 'vendor' }> => entry.kind === 'vendor')
  const polishedVendors = vendors.map((entry) => polishVendorEntry(entry)).filter((row) => !isRedundantVendorRow(row))
  const out: SectionEntry[] = []
  for (const entry of entries) {
    if (entry.kind === 'chip') {
      out.push({ kind: 'chip', chip: polishChip(entry.chip) })
      if (entry.chip.label === 'Store') {
        const peeled = peelMerchantStoreRequirement(entry.chip.value)
        if (peeled.requirement) {
          out.push({
            kind: 'chip',
            chip: {
              label: 'Requirement',
              value: peeled.requirement,
              stored: `Requirement ${peeled.requirement}`,
              valueKind: 'text',
            },
          })
        }
      }
      continue
    }
    if (entry.kind === 'vendor') {
      const polished = polishVendorEntry(entry)
      if (isRedundantVendorRow(polished)) continue
      out.push(polished)
      continue
    }
    if (entry.kind === 'line') {
      if (vendorCoversMashedLine(polishedVendors, entry.text)) continue
      if (parseMashedSoldByToken(entry.text) || parseMashedRecoverableLink(entry.text)) continue
      out.push({ kind: 'line', text: formatUserFacingCopy(entry.text) })
      continue
    }
    if (entry.kind === 'craftTable') {
      out.push({
        kind: 'craftTable',
        headers: entry.headers.map((header) => formatUserFacingCopy(header)),
        rows: entry.rows.map((row) => row.map((cell) => formatUserFacingCopy(cell))),
      })
      continue
    }
    out.push(entry)
  }
  return out
}

export function polishSectionPresentation(presented: SectionPresentation): SectionPresentation {
  const entries = polishEntries(presented.entries)
  const chips = presented.chips.map((chip) => polishChip(chip))
  const storedLines = presented.storedLines
    .map((line) => formatUserFacingCopy(line))
    .filter((line, index, all) => line && all.indexOf(line) === index)
  const unsplittable = presented.unsplittable.map((line) => formatUserFacingCopy(line))
  return { chips, storedLines, unsplittable, entries }
}