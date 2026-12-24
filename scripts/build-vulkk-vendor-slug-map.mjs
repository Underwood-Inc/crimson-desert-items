import { readFileSync, writeFileSync } from 'node:fs'
import { VULKK_STORE_BASE } from './vulkk-price.mjs'

const THGL = new URL('../data/scraped/thgl-vendor-stock.jsonl', import.meta.url).pathname
const URLS = new URL('../data/scraped/vulkk-store-urls.json', import.meta.url).pathname
const OUT = new URL('../data/scraped/vulkk-slug-vendor-names.json', import.meta.url).pathname

function norm(s) {
  return String(s)
    .toLowerCase()
    .replace(/['']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

/** @type {Map<string, string>} */
const urlByNorm = new Map()
for (const url of JSON.parse(readFileSync(URLS, 'utf8'))) {
  urlByNorm.set(norm(url.replace(VULKK_STORE_BASE, '').replace(/-/g, ' ')), url)
}

/** @type {Record<string, string>} */
const map = {}
for (const line of readFileSync(THGL, 'utf8').trim().split('\n').filter(Boolean)) {
  const { vendorName } = JSON.parse(line)
  const n = norm(vendorName)
  const url = urlByNorm.get(n)
  if (!url) continue
  const slug = url.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
  map[slug] = vendorName
}

map['house-lanford-equipment-shop'] = 'House Lanford Equipment Shop'
writeFileSync(OUT, JSON.stringify(map, null, 2))
console.log('slugs mapped', Object.keys(map).length)