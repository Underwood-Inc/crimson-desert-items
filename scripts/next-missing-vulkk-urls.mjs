/**
 * Print URLs still needing fetch (missing or <400 bytes).
 * Usage: node scripts/next-missing-vulkk-urls.mjs shops [limit]
 *        node scripts/next-missing-vulkk-urls.mjs items [limit]
 */
import { readFileSync, statSync } from 'node:fs'

const kind = process.argv[2]
const limit = Number(process.argv[3] ?? 20)

function needsFile(dir, slug) {
  try {
    const p = `${dir}/${slug}.md`
  const size = statSync(p).size
    if (size >= 400) return false
    const text = readFileSync(p, 'utf8')
    if (/404 Not Found/i.test(text) && text.includes('vulkk.com/database/crimson-desert/items/')) {
      return false
    }
    return true
  } catch {
    return true
  }
}

if (kind === 'shops') {
  const urls = JSON.parse(
    readFileSync(new URL('../data/scraped/vulkk-store-urls.json', import.meta.url).pathname, 'utf8'),
  )
  const dir = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
  const out = urls.filter((url) => {
    const slug = url.replace(/\/$/, '').split('/').pop()
    return needsFile(dir, slug)
  })
  console.log(out.slice(0, limit).join('\n'))
  console.error(`remaining ${out.length}`)
} else if (kind === 'items') {
  const targets = JSON.parse(
    readFileSync(new URL('../data/scraped/vulkk-item-fetch-urls.json', import.meta.url).pathname, 'utf8'),
  )
  const dir = new URL('../data/scraped/vulkk-item-markdown/', import.meta.url).pathname
  const out = targets
    .map((t) => t.url)
    .filter((url) => {
      const slug = url.replace(/\/$/, '').split('/').pop()
      return needsFile(dir, slug)
    })
  console.log(out.slice(0, limit).join('\n'))
  console.error(`remaining ${out.length}`)
} else {
  console.error('usage: shops|items [limit]')
  process.exit(1)
}