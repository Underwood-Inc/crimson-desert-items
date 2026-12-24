/**
 * Copy WebFetch artifact files into data/scraped/vulkk-shop-markdown/{slug}.md
 * Usage: node scripts/import-vulkk-fetch-artifacts.mjs /path/to/artifact.txt ...
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { VULKK_STORE_BASE } from './vulkk-price.mjs'

const OUT = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
mkdirSync(OUT, { recursive: true })

for (const file of process.argv.slice(2)) {
  const text = readFileSync(file, 'utf8')
  const url =
    text.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/stores\/[a-z0-9-]+\//)?.[0] ??
    text.match(/Page URL:\s*(https:\/\/[^\s]+)/)?.[1]
  if (!url) {
    console.error('no url in', file)
    continue
  }
  const slug = url.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
  writeFileSync(`${OUT}/${slug}.md`, text)
  console.log('wrote', slug)
}