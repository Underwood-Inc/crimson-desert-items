/**
 * Plain-text report: metadata favorite vs list-tier favorites (for PR / owner).
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  derivedFavoriteFoodEntries,
  loadPetTrustDataset,
  metadataFavoriteEntry,
  petSlugFromItemId,
  trustFoodFavoritePointsTier,
} from './lib/petTrustSections.mjs'
import { DatabaseSync } from 'node:sqlite'

const pets = loadPetTrustDataset()
const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)
const slugs = db
  .prepare(
    `SELECT item_id FROM item_sections WHERE title = 'Food''s Trust Points' AND item_id LIKE 'pet-%' ORDER BY item_id`,
  )
  .all()
  .map((row) => petSlugFromItemId(row.item_id))
  .filter(Boolean)

const corrections = []
const metadataEvidence = []

for (const slug of slugs) {
  const trust = pets[slug]?.trust
  if (!trust) continue
  const meta = metadataFavoriteEntry(trust)
  const derived = derivedFavoriteFoodEntries(trust)
  const tier = trustFoodFavoritePointsTier(trust)
  if (!meta) continue

  const derivedLabels = derived.map((r) => `${r.name} +${r.points}`).join('; ')
  const metaLabel = `${meta.name} +${meta.points}`
  const metaMatchesDerived = derived.some((r) => r.name === meta.name && r.points === meta.points)

  if (!metaMatchesDerived) {
    corrections.push({
      pet: slug,
      oldFavorite: metaLabel,
      newFavorites: derivedLabels || `(tier +${tier}, none labeled)`,
      tierPoints: tier,
      source: 'crimsondb-pet-trust.json trust.items minimum points tier',
    })
  }
}

const outPath = fileURLToPath(
  new URL('../data/scraped/pet-food-trust-favorite-corrections.json', import.meta.url),
)
writeFileSync(
  outPath,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      rule: 'favorite link on each trust.items row at min(points); ignore trust.favorite metadata',
      petCount: slugs.length,
      metadataDisagreesCount: corrections.length,
      corrections,
      livePageNote:
        'CrimsonDB pet headers still show trust.favorite (e.g. Boarhound Lean Bird Meat +35); Food list shows expanded +10 meats including Fine Meat.',
      metadataEvidence,
    },
    null,
    2,
  ),
)
console.log(`Wrote ${corrections.length} favorite corrections to ${outPath}`)