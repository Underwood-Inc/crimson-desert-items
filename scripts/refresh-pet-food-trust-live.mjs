/**
 * Re-fetch all pet food trust data from live CrimsonDB pages.
 * Updates data/scraped/pet-food-trust-live-pages.json (run before validate or release).
 */
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const result = spawnSync(process.execPath, ['scripts/validate-pet-food-trust-live.mjs'], {
  cwd: repoRoot,
  stdio: 'inherit',
})
if (result.status !== 0) process.exit(result.status ?? 1)

spawnSync(
  process.execPath,
  [
    '--input-type=module',
    '-e',
    `
    import { readFileSync, writeFileSync } from 'node:fs';
    import { fileURLToPath } from 'node:url';
    const v = JSON.parse(readFileSync('data/scraped/pet-food-trust-validation.json','utf8'));
    const livePages = { generatedAt: v.summary.generatedAt, sourcedFrom: 'https://crimsondb.gg/pets/', petCount: v.pets.length, pets: {} };
    for (const p of v.pets) {
      if (!p.fetchOk) { livePages.pets[p.slug] = { fetchOk: false, sourceUrl: p.sourceUrl }; continue; }
      livePages.pets[p.slug] = { sourceUrl: p.sourceUrl, favorite: p.live.favorite, foods: p.live.foods };
    }
    writeFileSync('data/scraped/pet-food-trust-live-pages.json', JSON.stringify(livePages, null, 2));
    console.log('Updated pet-food-trust-live-pages.json');
    `,
  ],
  { cwd: repoRoot, stdio: 'inherit' },
)