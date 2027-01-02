/**
 * Extract Crimson Desert itemKey metadata from CrimsonDB public Nuxt bundles.
 * Output: data/scraped/crimsondb-item-keys.json (committed; run when bundles update).
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT_PATH = fileURLToPath(
  new URL('../data/scraped/crimsondb-item-keys.json', import.meta.url),
)

const SOURCE_URLS = [
  'https://crimsondb.gg/_nuxt/B3nNaOkE.js',
  'https://crimsondb.gg/_nuxt/Cy1DXmZg.js',
  'https://crimsondb.gg/_nuxt/CE-bKmEX.js',
]

const map = new Map()

for (const url of SOURCE_URLS) {
  const text = await fetch(url).then((response) => {
    if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.status}`)
    return response.text()
  })
  for (const match of text.matchAll(
    /"key":(\d+),"stringKey":"([^"]*)","slug":"([^"]*)","name":"([^"]+)"/g,
  )) {
    map.set(match[1], {
      key: Number(match[1]),
      stringKey: match[2],
      slug: match[3],
      name: match[4],
    })
  }
  for (const match of text.matchAll(/"itemKey":(\d+),"points":\d+,"itemName":"([^"]+)"/g)) {
    if (!map.has(match[1])) {
      map.set(match[1], { key: Number(match[1]), name: match[2] })
    }
  }
}

const items = Object.fromEntries([...map.entries()].sort((a, b) => Number(a[0]) - Number(b[0])))

writeFileSync(
  OUT_PATH,
  JSON.stringify(
    {
      sourcedFrom: SOURCE_URLS,
      generatedAt: new Date().toISOString(),
      items,
    },
    null,
    2,
  ),
)

console.log(`Wrote ${map.size} item keys to ${OUT_PATH}`)