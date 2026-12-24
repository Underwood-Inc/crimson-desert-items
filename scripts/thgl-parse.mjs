/** @typedef {{ vendorName: string, copper: number, href: string, text: string }} ThglVendorQuote */
/** @typedef {{ name: string, href: string, category: string, priceCopper: number | null, descriptionLead: string | null, vendors: ThglVendorQuote[] }} ThglItemPrices */

const COPPER_RE = /(\d[\d,]*)\s*Copper/i
const SILVER_RE = /(\d+(?:\.\d+)?)\s*Silver/i

/**
 * @param {string} href
 * @returns {{ vendorName: string, stall: number } | null}
 */
export function streetVendorFromHref(href) {
  const match = (href ?? '').match(/vendor_store_(south|north|desert)_(\d+)_streetvendor/i)
  if (!match) return null
  const region =
    match[1] === 'south' ? 'Southern' : match[1] === 'north' ? 'Northern' : 'Desert'
  const stall = Number(match[2])
  if (!Number.isFinite(stall)) return null
  return { vendorName: `${region} Street Vendor #${stall}`, stall }
}

/**
 * Street vendor links mash stall number and copper when middle dot is missing.
 * @param {string} text
 * @param {string} href
 */
export function parseStreetVendorLinkText(text, href) {
  const street = streetVendorFromHref(href)
  if (!street) return null
  const normalized = text.replace(/\s+/g, ' ').trim()
  const hashAt = normalized.indexOf('#')
  if (hashAt < 0) return null
  const afterHash = normalized.slice(hashAt + 1)
  const stallText = String(street.stall)
  if (!afterHash.startsWith(stallText)) return null
  const rest = afterHash.slice(stallText.length).trim()
  const copperMatch = rest.match(/^(\d[\d,]*)\s*Copper\b/i)
  if (!copperMatch) return null
  const copper = Number(copperMatch[1].replaceAll(',', ''))
  if (!Number.isFinite(copper)) return null
  return {
    copper,
    currency: 'copper',
    amountText: copperMatch[1],
    vendorName: street.vendorName,
  }
}

/**
 * @param {string} text
 * @param {string} [href]
 */
export function parseVendorLinkText(text, href = '') {
  const fromStreet = href ? parseStreetVendorLinkText(text, href) : null
  if (fromStreet) return fromStreet
  const normalized = text.replace(/\s+/g, ' ').trim()
  const silver = normalized.match(SILVER_RE)
  if (silver) {
    const amount = Number(silver[1].replaceAll(',', ''))
    if (Number.isFinite(amount)) {
      const vendorName = normalized.slice(0, silver.index).replace(/\s*·.*$/, '').trim()
      return {
        copper: Math.round(amount * 100),
        currency: 'silver',
        amountText: silver[1],
        vendorName,
      }
    }
  }
  const copperMatches = [...normalized.matchAll(/(\d[\d,]*)\s*Copper/gi)]
  if (copperMatches.length === 0) return null
  const last = copperMatches[copperMatches.length - 1]
  const amount = Number(last[1].replaceAll(',', ''))
  if (!Number.isFinite(amount)) return null
  const vendorName = normalized
    .slice(0, last.index)
    .replace(/\s*·.*$/, '')
    .trim()
  return { copper: amount, currency: 'copper', amountText: last[1], vendorName }
}

/**
 * @param {string} bodyText
 */
export function parsePriceLine(bodyText) {
  const lines = bodyText.split('\n').map((l) => l.trim()).filter(Boolean)
  const idx = lines.indexOf('PRICE')
  if (idx < 0 || !lines[idx + 1]) return null
  const raw = lines[idx + 1].replaceAll(',', '')
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null
  const value = Number(raw)
  if (!Number.isFinite(value)) return null
  if (raw.includes('.')) return { copper: Math.round(value * 100), amountText: raw, currency: 'silver' }
  return { copper: value, amountText: raw, currency: 'copper' }
}

export function parseDescriptionLead(bodyText) {
  const lines = bodyText
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  const skip = new Set(['PRICE', 'MAX STACK', 'SOLD BY', 'Sold by', 'CRAFTED BY', 'Crafted By'])
  for (const line of lines) {
    if (skip.has(line)) break
    if (/^Database\b/i.test(line)) continue
    if (line.length < 40 || !/[.!?]$/.test(line)) continue
    return line
  }
  for (const line of lines) {
    if (skip.has(line)) break
    if (/^Database\b/i.test(line)) continue
    if (line.length >= 40 && /[A-Za-z]/.test(line)) return line
  }
  return null
}

/**
 * @param {{ name: string, href: string, category: string, bodyText: string, vendorLinkTexts: { href: string, text: string }[] }} input
 * @returns {ThglItemPrices}
 */
export function parseThglItemPage(input) {
  const price = parsePriceLine(input.bodyText)
  const descriptionLead = parseDescriptionLead(input.bodyText)
  /** @type {ThglVendorQuote[]} */
  const vendors = []
  const seen = new Set()
  for (const link of input.vendorLinkTexts ?? []) {
    const parsed = parseVendorLinkText(link.text, link.href)
    if (!parsed) continue
    const vendorName = parsed.vendorName || link.text.split(/\d/)[0]?.trim() || 'Vendor'
    const key = `${vendorName}|${parsed.copper}`
    if (seen.has(key)) continue
    seen.add(key)
    vendors.push({
      vendorName,
      copper: parsed.copper,
      href: link.href,
      text: link.text,
    })
  }
  return {
    name: input.name,
    href: input.href,
    category: input.category,
    priceCopper: price?.copper ?? null,
    descriptionLead,
    vendors,
  }
}

/**
 * @param {ThglItemPrices} item
 * @param {{ craftableOutput: boolean, cannotSell: boolean }} flags
 */
export function inferSellCopper(item, flags) {
  if (flags.cannotSell || item.priceCopper == null) return null
  const vendorCoppers = item.vendors.map((v) => v.copper)
  if (vendorCoppers.length === 0) return item.priceCopper
  const minV = Math.min(...vendorCoppers)
  const maxV = Math.max(...vendorCoppers)
  const price = item.priceCopper
  if (flags.craftableOutput) return price
  if (
    !flags.craftableOutput &&
    price === minV &&
    minV === maxV &&
    price >= 10_000
  ) {
    return null
  }
  if (price < minV) return price
  // th.gl headline PRICE often equals the sole vendor buy price, not merchant sell.
  if (price === minV && minV === maxV) return null
  if (price <= maxV && price >= minV) return price
  if (price === minV && minV === maxV && price >= 500_000) return null
  if (price > maxV && vendorCoppers.every((v) => v === price)) return null
  return null
}