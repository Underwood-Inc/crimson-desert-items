// @ts-nocheck — phased sold-by merge; strict unused-import cleanup pending
import {
  normalizeVendorShop,
  vendorShopNamesMatch,
  parseSellerShopAfterRequirementLine,
  expandShopLabel,
  type VendorListingRow,
} from './vendorPresentation.ts'
import type { SoldByVendorRow } from './soldByCollectTypes.ts'
import { canonicalProvisionerShop } from './soldByVendorShop.ts'

export function shopsMatchForStoredRequirement(storedShop: string, rowShop: string): boolean {
  const stored = normalizeVendorShop(storedShop)
  const row = normalizeVendorShop(rowShop)
  if (!stored || !row) return false
  if (stored === row || vendorShopNamesMatch(stored, row)) return true
  if (/street vendor #?\d*$/i.test(stored) && /street vendor #?\d*$/i.test(row)) {
    const storedRegion = stored.match(/^(southern|northern|desert)/)?.[1]
    const rowRegion = row.match(/^(southern|northern|desert)/)?.[1]
    return Boolean(storedRegion && storedRegion === rowRegion)
  }
  return false
}

export function applyStoredRequirementsToVendors(
  storedPairs: VendorListingRow[],
  vendors: SoldByVendorRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
) {
  for (const stored of storedPairs) {
    const requirement = stored.requirement?.trim()
    if (!requirement) continue
    const seller = stored.seller.trim()
    const shop = canonicalProvisionerShop(
      seller,
      expandShopLabel(stored.shop, seller),
      readableBySeller,
      vendorShopAliases,
    )
    const row =
      vendors.find(
        (entry) =>
          shopsMatchForStoredRequirement(shop, entry.shop) ||
          (seller && entry.seller.trim() === seller && shopsMatchForStoredRequirement(shop, entry.shop)),
      ) ??
      vendors.find((entry) => seller && entry.seller.trim() === seller)
    if (row && !row.requirement) row.requirement = requirement
    const sharedShop =
      /stargazers' tavern|house grace tavern/i.test(normalizeVendorShop(shop)) ||
      (/street vendor/i.test(normalizeVendorShop(shop)) && !seller)
    if (sharedShop) {
      for (const entry of vendors) {
        if (entry.requirement?.trim()) continue
        if (shopsMatchForStoredRequirement(shop, entry.shop)) entry.requirement = requirement
      }
    }
  }
}

export function attachRequirementsFromCatalogLines(
  allLines: string[],
  vendors: SoldByVendorRow[],
  readableBySeller: Map<string, string>,
  vendorShopAliases: ReadonlyMap<string, string>,
) {
  for (const raw of allLines) {
    const line = raw.trim()
    if (!line) continue
    for (const stored of parseSellerShopAfterRequirementLine(line)) {
      if (!stored.requirement) continue
      applyStoredRequirementsToVendors([stored], vendors, readableBySeller, vendorShopAliases)
    }
    const trust = line.match(/^Trust\s+\d+\s+with\s+(.+)$/i)
    if (trust?.[1]) {
      const owner = trust[1].trim()
      const row =
        vendors.find((entry) => entry.seller.trim().toLowerCase() === owner.toLowerCase()) ??
        vendors.find((entry) => normalizeVendorShop(entry.shop) === normalizeVendorShop(owner))
      if (row && !row.requirement) row.requirement = line
    }
    if (/^Once you have\b.+\bSupply Contract\b/i.test(line)) {
      for (const row of vendors) {
        if (row.requirement?.includes('Supply Contract')) continue
        if (
          /Tailor'?s Shop|Costume Shop|Provisioner'?s Shop|Outfitter$/i.test(row.shop) &&
          row.prices.length > 0
        ) {
          row.requirement = row.requirement ? `${row.requirement} · ${line}` : line
        }
      }
    }
    if (/^Trust\s+\d+\s+with\b.+\bUntil you have\b.+\bSupply Contract\b/i.test(line)) {
      const owner = line.match(/Trust\s+\d+\s+with\s+([^·]+)/i)?.[1]?.trim().toLowerCase()
      if (owner) {
        const row = vendors.find((entry) => entry.seller.trim().toLowerCase() === owner)
        if (row) row.requirement = line
      }
    }
  }
}

export function sanitizeVendorRowRequirement(row: SoldByVendorRow) {
  const text = row.requirement?.trim()
  if (!text) return
  if (/Until you (?:learn|know|have)\b/i.test(text)) return
  if (!text.includes(' · ')) return
  const sellerKey = row.seller.trim().toLowerCase()
  const shopNorm = normalizeVendorShop(row.shop)
  const parts = text
    .split(' · ')
    .map((part) => part.trim())
    .filter(Boolean)
  const kept = parts.filter((part) => {
    if (/^Until you (?:learn|know|have)\b/i.test(part)) return true
    if (/^Once you have\b.+\bSupply Contract\b/i.test(part)) return true
    if (/^Trust\s+\d+\s+with\b/i.test(part) && parts.some((p) => /^Until you (?:learn|know|have)\b/i.test(p))) {
      return true
    }
    const trust = part.match(/^Trust\s+\d+\s+with\s+(.+)$/i)
    if (trust?.[1]) {
      const who = trust[1].trim().toLowerCase()
      if (sellerKey && who === sellerKey) return true
      if (normalizeVendorShop(who) === shopNorm) return true
      return false
    }
    if (
      /Provisioner'?s Shop$/i.test(part) ||
      (/Shop$/i.test(part) && part.length > 20)
    ) {
      const partNorm = normalizeVendorShop(part)
      return partNorm === shopNorm || shopNorm.includes(partNorm) || partNorm.includes(shopNorm)
    }
    return true
  })
  row.requirement = kept.length > 0 ? kept.join(' · ') : undefined
}

