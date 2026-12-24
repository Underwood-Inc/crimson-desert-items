/**
 * Compile VULKK shop/item markdown (from WebFetch) into JSONL artifacts.
 */
import { readFileSync, writeFileSync, readdirSync, mkdirSync, existsSync } from 'node:fs'
import { dirname, basename } from 'node:path'
import { vulkkPriceTextToCopper, VULKK_STORE_BASE } from './vulkk-price.mjs'

const SHOP_MD_DIR = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
const ITEM_MD_DIR = new URL('../data/scraped/vulkk-item-markdown/', import.meta.url).pathname
const SHOP_OUT = new URL('../data/scraped/vulkk-shop-prices.jsonl', import.meta.url).pathname
const ITEM_OUT = new URL('../data/scraped/vulkk-item-sells.jsonl', import.meta.url).pathname

function parseShopMarkdown(text, shopUrl) {
  const slug = shopUrl.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
  const lines = text.split('\n').map((l) => l.trim())
  const h1 = lines.find(
    (l) => l.startsWith('# ') && !l.includes('Content from') && !l.includes('http'),
  )
  const shopName = h1?.replace(/^#\s+/, '').trim() ?? slug
  const currencyLine = lines.find((l) => /^Currency:/i.test(l))
  const currency = currencyLine?.replace(/^Currency:\s*/i, '').trim() ?? null

  /** @type {{ name: string, priceText: string, level: string | null, stock: string | null, copper: number | null }[]} */
  const items = []
  for (const line of lines) {
    if (!line.startsWith('|')) continue
    const cells = line
      .split('|')
      .map((c) => c.trim())
      .filter((c) => c.length > 0)
    if (cells.length < 3 || /^item$/i.test(cells[0]) || /^---/.test(cells[0])) continue
    const priceText = cells[cells.length - 1]
    const name = cells[0]
      .replace(/\s+\d+\s+Trust.*/i, '')
      .replace(/\s+Found in.*/i, '')
      .replace(/\s+Quest reward.*/i, '')
      .trim()
    const level = cells.length >= 4 ? cells[1] || null : null
    const stock =
      cells.length >= 4
        ? cells[cells.length - 2] || null
        : cells.length === 3
          ? cells[1]
          : null
    if (!name) continue
    if (!priceText || !/^\d/.test(priceText)) continue
    items.push({
      name,
      priceText: priceText.trim(),
      level: level?.trim() || null,
      stock: stock?.trim() || null,
      copper: vulkkPriceTextToCopper(priceText),
    })
  }
  return { shopName, shopSlug: slug, shopUrl, currency, items }
}

function parseItemSellMarkdown(text, itemUrl) {
  const slug = itemUrl.split('/items/')[1]?.replace(/\/$/, '') ?? ''
  const h1 = text
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l.startsWith('# ') && !l.includes('Content from') && !l.includes('http'))
  const name = h1?.replace(/^#\s+/, '').trim() ?? slug
  const sellMatch = text.match(/\bSell\s*\n+\s*(\d+(?:\.\d+)?)/i) ?? text.match(/\bSell\s+(\d+(?:\.\d+)?)/i)
  const sellText = sellMatch?.[1] ?? null
  return {
    name,
    slug,
    itemUrl,
    sellText,
    sellCopper: sellText ? vulkkPriceTextToCopper(sellText) : null,
  }
}

function compileDir(mdDir, outPath, parseFn) {
  mkdirSync(dirname(outPath), { recursive: true })
  if (!existsSync(mdDir)) {
    writeFileSync(outPath, '')
    return 0
  }
  const files = readdirSync(mdDir).filter((f) => f.endsWith('.md') || f.endsWith('.txt'))
  const lines = []
  for (const file of files) {
    const raw = readFileSync(`${mdDir}/${file}`, 'utf8')
    const urlMatch = raw.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/(?:stores|items)\/[^\s)]+/)
    const url = urlMatch?.[0] ?? ''
    if (!url) continue
    const parsed = parseFn(raw, url.endsWith('/') ? url : `${url}/`)
    lines.push(JSON.stringify(parsed))
  }
  writeFileSync(outPath, `${lines.join('\n')}\n`)
  return lines.length
}

const shops = compileDir(SHOP_MD_DIR, SHOP_OUT, parseShopMarkdown)
const items = compileDir(ITEM_MD_DIR, ITEM_OUT, parseItemSellMarkdown)
console.log(JSON.stringify({ shops, items, shopOut: SHOP_OUT, itemOut: ITEM_OUT }, null, 2))