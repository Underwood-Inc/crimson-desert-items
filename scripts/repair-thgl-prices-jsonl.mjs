/**
 * Re-parse vendor quotes in thgl-prices.jsonl using href-aware street vendor parsing.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { parseVendorLinkText, streetVendorFromHref } from './thgl-parse.mjs'

const JSONL = new URL('../data/scraped/thgl-prices.jsonl', import.meta.url).pathname
const lines = readFileSync(JSONL, 'utf8').trim().split('\n').filter(Boolean)

let repaired = 0
let dropped = 0
const out = []

for (const line of lines) {
  const page = JSON.parse(line)
  if (!page.vendors?.length) {
    out.push(line)
    continue
  }
  const vendors = []
  const seen = new Set()
  for (const vendor of page.vendors) {
    const href = vendor.href ?? ''
    const text = vendor.text ?? ''
    const parsed = parseVendorLinkText(text, href)
    if (!parsed) {
      dropped++
      continue
    }
    let vendorName = parsed.vendorName
    const street = streetVendorFromHref(href)
    if (street) vendorName = street.vendorName
    const key = `${vendorName}|${parsed.copper}`
    if (seen.has(key)) continue
    seen.add(key)
    vendors.push({
      vendorName,
      copper: parsed.copper,
      href,
      text,
    })
    if (vendorName !== vendor.vendorName || parsed.copper !== vendor.copper) repaired++
  }
  out.push(JSON.stringify({ ...page, vendors }))
}

writeFileSync(JSONL, `${out.join('\n')}\n`)
console.log(JSON.stringify({ rows: out.length, repaired, droppedVendors: dropped }, null, 2))