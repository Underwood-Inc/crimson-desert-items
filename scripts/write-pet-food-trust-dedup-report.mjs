/**
 * Write data/scraped/pet-food-trust-dedup-report.json and .md from live captures.
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { summarizePetFoodTrustDedupe } from './lib/petFoodTrustLiveApply.mjs'
import { buildItemLookup, loadGameItemKeys } from './lib/catalogItemIntegrity.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const jsonPath = fileURLToPath(new URL('../data/scraped/pet-food-trust-dedup-report.json', import.meta.url))
const mdPath = fileURLToPath(new URL('../data/scraped/pet-food-trust-dedup-report.md', import.meta.url))
const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))

const db = new DatabaseSync(dbPath)
const lookup = { gameKeys: loadGameItemKeys(), ...buildItemLookup(db) }
const summary = summarizePetFoodTrustDedupe(undefined, lookup)
summary.generatedAt = new Date().toISOString()

writeFileSync(jsonPath, `${JSON.stringify(summary, null, 2)}\n`)

const withCollapses = summary.pets.filter((p) => p.collapsedRepeatRows > 0)
const lines = [
  '# Pet food trust dedupe report',
  '',
  `Generated: ${summary.generatedAt}`,
  '',
  `- **Pets:** ${summary.totalPets}`,
  `- **Total repeat rows collapsed:** ${summary.totalCollapsedRepeatRows}`,
  `- **Pets with ≥1 collapse:** ${withCollapses.length}`,
  '',
  '## Boarhound / Guard Dog Boarhound',
  '',
]
for (const slug of ['boarhound', 'guard-dog-boarhound']) {
  const row = summary.pets.find((p) => p.slug === slug)
  if (!row) continue
  lines.push(
    `- **${slug}:** ${row.rawFoodCount} live rows → **${row.dedupedFoodCount}** stored (${row.collapsedRepeatRows} collapsed)`,
  )
}
lines.push('', '## Per-pet collapses (non-zero only)', '', '| Pet | Raw | Deduped | Collapsed | Point merges |', '|-----|-----|---------|-----------|--------------|')
for (const row of withCollapses) {
  lines.push(
    `| ${row.slug} | ${row.rawFoodCount} | ${row.dedupedFoodCount} | ${row.collapsedRepeatRows} | ${row.pointMerges.length} |`,
  )
}
writeFileSync(mdPath, `${lines.join('\n')}\n`)
console.log(`wrote ${jsonPath} and ${mdPath}`)