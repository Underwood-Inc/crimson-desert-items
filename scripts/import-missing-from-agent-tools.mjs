/**
 * Import any agent-tools artifacts whose URL slug is still missing (<400 bytes).
 */
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { VULKK_STORE_BASE, VULKK_ITEM_BASE } from './vulkk-price.mjs'

const toolsDir =
  process.env.CURSOR_AGENT_TOOLS_DIR ??
  '/home/ubuntu/.cursor/projects/workspace/agent-tools'

const SHOP_DIR = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
const ITEM_DIR = new URL('../data/scraped/vulkk-item-markdown/', import.meta.url).pathname
mkdirSync(SHOP_DIR, { recursive: true })
mkdirSync(ITEM_DIR, { recursive: true })

function needs(dir, slug) {
  try {
    const p = `${dir}/${slug}.md`
    if (statSync(p).size >= 400) return false
    const text = readFileSync(p, 'utf8')
    if (/404 Not Found/i.test(text)) return false
    return true
  } catch {
    return true
  }
}

let imported = 0
for (const f of readdirSync(toolsDir).filter((x) => x.endsWith('.txt'))) {
  const p = `${toolsDir}/${f}`
  const text = readFileSync(p, 'utf8')
  const storeUrl = text.match(
    /https:\/\/vulkk\.com\/database\/crimson-desert\/stores\/[a-z0-9-]+\//,
  )?.[0]
  const itemUrl = text.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/items\/[a-z0-9-]+\//)?.[0]
  if (storeUrl) {
    const slug = storeUrl.replace(VULKK_STORE_BASE, '').replace(/\/$/, '')
    if (needs(SHOP_DIR, slug)) {
      writeFileSync(`${SHOP_DIR}/${slug}.md`, text)
      imported++
    }
  } else if (itemUrl) {
    const slug = itemUrl.replace(VULKK_ITEM_BASE, '').replace(/\/$/, '')
    if (needs(ITEM_DIR, slug)) {
      writeFileSync(`${ITEM_DIR}/${slug}.md`, text)
      imported++
    }
  } else if (/Error fetching URL.*vulkk\.com\/database\/crimson-desert\/items\//.test(text)) {
    const url = text.match(/https:\/\/vulkk\.com\/database\/crimson-desert\/items\/[a-z0-9-]+\//)?.[0]
    const slug = url?.replace(VULKK_ITEM_BASE, '').replace(/\/$/, '')
    if (slug && needs(ITEM_DIR, slug)) {
      writeFileSync(`${ITEM_DIR}/${slug}.md`, text)
      imported++
    }
  }
}
console.log('imported', imported)