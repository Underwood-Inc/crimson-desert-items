/**
 * Copy WebFetch artifact files into data/scraped/vulkk-*-markdown/{slug}.md
 * Usage: node scripts/import-vulkk-fetch-artifacts.mjs /path/to/artifact.txt ...
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { VULKK_STORE_BASE, VULKK_ITEM_BASE } from './vulkk-price.mjs'

const SHOP_OUT = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
const ITEM_OUT = new URL('../data/scraped/vulkk-item-markdown/', import.meta.url).pathname
mkdirSync(SHOP_OUT, { recursive: true })
mkdirSync(ITEM_OUT, { recursive: true })

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, 'utf8')
  const storeUrl =
    text.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/stores\/[a-z0-9-]+\//)?.[0]
  const itemUrl = text.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/items\/[a-z0-9-]+\//)?.[0]
  const url =
    storeUrl ?? itemUrl ?? text.match(/Page URL:\s*(https:\/\/[^\s]+)/)?.[1]
  if (!url) {
    console.error('no url in', file)
    continue
  }
  if (url.includes('/stores/')) {
    const slug = url.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
    writeFileSync(`${SHOP_OUT}/${slug}.md`, text)
    console.log('shop', slug)
  } else if (url.includes('/items/')) {
    const slug = url.replace(VULKK_ITEM_BASE, '').replace(/\/$/, '')
    writeFileSync(`${ITEM_OUT}/${slug}.md`, text)
    console.log('item', slug)
  } else {
    console.error('unknown url', url, 'in', file)
  }
}