/**
 * Extract pet/mount trust foods from CrimsonDB public pets bundle.
 * Output: data/scraped/crimsondb-pet-trust.json
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const OUT_PATH = fileURLToPath(new URL('../data/scraped/crimsondb-pet-trust.json', import.meta.url))
const SOURCE_URL = 'https://crimsondb.gg/_nuxt/B3nNaOkE.js'

const text = await fetch(SOURCE_URL).then((response) => {
  if (!response.ok) throw new Error(`Failed to fetch ${SOURCE_URL}: ${response.status}`)
  return response.text()
})

const pets = {}
for (const match of text.matchAll(
  /\{"key":(\d+),"stringKey":"(Animal_[^"]+)","slug":"([^"]+)","name":"([^"]+)"[\s\S]*?"trust":(\{[\s\S]*?\})\s*,"_loc":\{/g,
)) {
  const slug = match[3]
  const name = match[4]
  let trust
  try {
    trust = JSON.parse(match[5])
  } catch {
    continue
  }
  if (!trust?.items?.length) continue
  pets[slug] = {
    key: Number(match[1]),
    stringKey: match[2],
    slug,
    name,
    trust: {
      favorite: trust.favorite ?? null,
      items: trust.items,
    },
  }
}

writeFileSync(
  OUT_PATH,
  JSON.stringify(
    {
      sourcedFrom: [SOURCE_URL],
      generatedAt: new Date().toISOString(),
      petCount: Object.keys(pets).length,
      pets,
    },
    null,
    2,
  ),
)

console.log(`Wrote ${Object.keys(pets).length} pets with trust foods to ${OUT_PATH}`)