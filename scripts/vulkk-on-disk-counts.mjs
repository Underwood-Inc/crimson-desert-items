import { readFileSync, statSync } from 'node:fs'

function countOk(dir, slugs) {
  let ok = 0
  for (const slug of slugs) {
    try {
      const p = `${dir}/${slug}.md`
      const size = statSync(p).size
      const text = readFileSync(p, 'utf8')
      if (size >= 400 || /404 Not Found/i.test(text)) ok++
    } catch {
      /* missing */
    }
  }
  return ok
}

const shopUrls = JSON.parse(
  readFileSync(new URL('../data/scraped/vulkk-store-urls.json', import.meta.url).pathname, 'utf8'),
)
const itemTargets = JSON.parse(
  readFileSync(new URL('../data/scraped/vulkk-item-fetch-urls.json', import.meta.url).pathname, 'utf8'),
)
const shopSlugs = shopUrls.map((u) => u.replace(/\/$/, '').split('/').pop())
const itemSlugs = itemTargets.map((t) => t.url.replace(/\/$/, '').split('/').pop())
const shopDir = new URL('../data/scraped/vulkk-shop-markdown/', import.meta.url).pathname
const itemDir = new URL('../data/scraped/vulkk-item-markdown/', import.meta.url).pathname

console.log(
  JSON.stringify(
    {
      shopsOnDisk: countOk(shopDir, shopSlugs),
      shopsTotal: shopSlugs.length,
      itemsOnDisk: countOk(itemDir, itemSlugs),
      itemsTotal: itemSlugs.length,
    },
    null,
    2,
  ),
)