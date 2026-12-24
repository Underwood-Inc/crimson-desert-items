/**
 * Build vulkk-shop-prices.jsonl from cached WebFetch markdown, then fill gaps from
 * th.gl vendor stock where Cloudflare blocks direct VULKK fetch on the VM.
 * th.gl rows are only used when no compiled VULKK row exists for that shop slug.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { VULKK_STORE_BASE } from './vulkk-price.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
execFileSync('node', ['scripts/compile-vulkk-scraped.mjs'], { cwd: ROOT, stdio: 'inherit' })

const SHOP_OUT = new URL('../data/scraped/vulkk-shop-prices.jsonl', import.meta.url).pathname
const THGL = new URL('../data/scraped/thgl-vendor-stock.jsonl', import.meta.url).pathname
const URLS = new URL('../data/scraped/vulkk-store-urls.json', import.meta.url).pathname

function normShopKey(name) {
  return String(name ?? '')
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** @type {Map<string, string>} */
const urlByNorm = new Map()
for (const url of JSON.parse(readFileSync(URLS, 'utf8'))) {
  const slug = url.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
  const key = normShopKey(slug.replace(/-/g, ' '))
  urlByNorm.set(key, url)
}

const ALIASES = new Map([
  [normShopKey('Camp Outfitter'), 'camp-quartermaster'],
  [normShopKey('WhiteMt Equipment'), 'house-lanford-equipment-shop'],
  [normShopKey('Greymane Camp Provisioner'), 'base-camp-provisioner-s-shop'],
])

function shopUrlForVendorName(vendorName) {
  const aliasSlug = ALIASES.get(normShopKey(vendorName))
  if (aliasSlug) return `${VULKK_STORE_BASE}${aliasSlug}/`
  const key = normShopKey(vendorName)
  if (urlByNorm.has(key)) return urlByNorm.get(key)
  for (const [k, url] of urlByNorm) {
    if (k.includes(key) || key.includes(k)) return url
  }
  return null
}

/** @type {Map<string, object>} */
const bySlug = new Map()
if (existsSync(SHOP_OUT)) {
  for (const line of readFileSync(SHOP_OUT, 'utf8').trim().split('\n').filter(Boolean)) {
    const row = JSON.parse(line)
    if (row.shopSlug) bySlug.set(row.shopSlug, row)
  }
}

let filled = 0
for (const line of readFileSync(THGL, 'utf8').trim().split('\n').filter(Boolean)) {
  const { vendorName, rows } = JSON.parse(line)
  const shopUrl = shopUrlForVendorName(vendorName)
  if (!shopUrl) continue
  const slug = shopUrl.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
  if (bySlug.has(slug) && bySlug.get(slug).items?.length > 0) continue
  const items = rows.map((r) => ({
    name: r.itemName,
    priceText: null,
    level: null,
    stock: null,
    copper: r.copper,
    provenance: 'thgl-vendor-stock-fallback',
  }))
  const existing = bySlug.get(slug)
  bySlug.set(slug, {
    shopName: vendorName,
    shopSlug: slug,
    shopUrl,
    currency: existing?.currency ?? null,
    items: existing?.items?.length ? existing.items : items,
    provenance: existing?.items?.length ? existing.provenance : 'thgl-vendor-stock-fallback',
  })
  filled++
}

const outLines = [...bySlug.values()].map((r) => JSON.stringify(r))
writeFileSync(SHOP_OUT, `${outLines.join('\n')}\n`)
console.log(JSON.stringify({ shops: outLines.length, thglFilled: filled }, null, 2))