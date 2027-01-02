/**
 * Build pre-fix (main SQLite vs resolved live) and post-fix validation summaries.
 */
import { execSync } from 'node:child_process'
import { readFileSync, writeFileSync, unlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { loadPetFoodTrustLivePages, buildTrustFoodFromLiveCapture } from './lib/petFoodTrustLiveApply.mjs'
import { buildItemLookup } from './lib/catalogItemIntegrity.mjs'
import { loadGameItemKeys } from './lib/petFoodTrustResolve.mjs'
import {
  diffLiveVsStoredFoods,
  normalizeFavorite,
  normalizeFoodTrustRows,
  parseStoredFavoriteFromLinks,
} from './lib/petFoodTrustPageParse.mjs'
import { resolveLiveCapture } from './lib/petFoodTrustResolve.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const livePagesPath = join(repoRoot, 'data/scraped/pet-food-trust-live-pages.json')
const currentDbPath = join(repoRoot, 'public/data/crimson-desert-items.sqlite')
const outJson = join(repoRoot, 'data/scraped/pet-food-trust-validation.json')
const outMd = join(repoRoot, 'data/scraped/pet-food-trust-validation-summary.md')

function mainDbPath() {
  const tmp = join(tmpdir(), `main-catalog-${Date.now()}.sqlite`)
  const buf = execSync('git show origin/main:public/data/crimson-desert-items.sqlite', {
    cwd: repoRoot,
    stdio: ['pipe', 'pipe', 'pipe'],
    maxBuffer: 128 * 1024 * 1024,
  })
  writeFileSync(tmp, buf)
  return tmp
}

function storedFromDb(db, slug) {
  const row = db
    .prepare(`SELECT lines_json, links_json FROM item_sections WHERE item_id = ? AND title = 'Food''s Trust Points'`)
    .get(`pet-${slug}`)
  if (!row) return { foods: [], favorite: null }
  const tokens = JSON.parse(row.lines_json ?? '[]')
  const linksRaw = JSON.parse(row.links_json ?? '[]')
  const rawFoods = []
  for (let i = 0; i < tokens.length - 1; i += 2) {
    rawFoods.push({ name: String(tokens[i]), points: Number(String(tokens[i + 1]).replace(/^\+/, '')) })
  }
  const foods = normalizeFoodTrustRows(rawFoods, db)
  const favorite = normalizeFavorite(parseStoredFavoriteFromLinks(linksRaw, rawFoods), db)
  return { foods, favorite }
}

function expectedFromLive(slug, gameKeys, itemsById, byName) {
  const capture = loadPetFoodTrustLivePages(livePagesPath)[slug]
  if (!capture?.foods?.length) return null
  return resolveLiveCapture(capture, gameKeys, itemsById, byName)
}

function comparePet(slug, stored, expected) {
  if (!expected) return { match: false, reason: 'no_live_capture' }
  const foodDiff = diffLiveVsStoredFoods(expected.foods, stored.foods)
  const favoriteDiff = []
  const liveFav = expected.favorite
  const storedFav = stored.favorite
  if (liveFav && !storedFav) favoriteDiff.push({ kind: 'missing_stored_favorite', live: liveFav })
  else if (!liveFav && storedFav) favoriteDiff.push({ kind: 'extra_stored_favorite', stored: storedFav })
  else if (liveFav && storedFav && (liveFav.name !== storedFav.name || liveFav.points !== storedFav.points)) {
    favoriteDiff.push({ kind: 'favorite_mismatch', live: liveFav, stored: storedFav })
  }
  const match =
    foodDiff.missingOnStored.length === 0 &&
    foodDiff.extraOnStored.length === 0 &&
    foodDiff.countMismatches.length === 0 &&
    foodDiff.wrongPoints.length === 0 &&
    favoriteDiff.length === 0 &&
    foodDiff.orderMatches
  return { match, foodDiff, favoriteDiff }
}

const slugs = Object.keys(loadPetFoodTrustLivePages(livePagesPath)).filter((slug) => slug && slug !== 'generatedAt')
const gameKeys = loadGameItemKeys()
const currentDb = new DatabaseSync(currentDbPath)
const currentLookup = buildItemLookup(currentDb)
const mainTmp = mainDbPath()
const mainDb = new DatabaseSync(mainTmp)

const preFix = []
const postFix = []

for (const slug of slugs.sort()) {
  const expected = expectedFromLive(slug, gameKeys, currentLookup.itemsById, currentLookup.byName)
  const mainStored = storedFromDb(mainDb, slug)
  const currentStored = storedFromDb(currentDb, slug)
  const pre = comparePet(slug, mainStored, expected)
  const post = comparePet(slug, currentStored, expected)
  preFix.push({ slug, ...pre, stored: mainStored, expected: { favorite: expected?.favorite, foodCount: expected?.foods?.length } })
  postFix.push({ slug, ...post })
}

unlinkSync(mainTmp)

const preMatched = preFix.filter((p) => p.match)
const preWrong = preFix.filter((p) => !p.match)
const postMatched = postFix.filter((p) => p.match)

const notable = ['coot', 'beaver', 'boarhound', 'guard-dog-boarhound']
const notablePre = notable.map((slug) => {
  const row = preFix.find((p) => p.slug === slug)
  return {
    slug,
    match: row?.match,
    mainFoodCount: row?.stored?.foods?.length,
    liveFoodCount: row?.expected?.foodCount,
    mainFavorite: row?.stored?.favorite,
    liveFavorite: row?.expected?.favorite,
    foodDiff: row?.foodDiff,
    favoriteDiff: row?.favoriteDiff,
  }
})

const generatedAt = new Date().toISOString()
const report = {
  summary: {
    generatedAt,
    totalPets: slugs.length,
    preFix: {
      alreadyCorrect: preMatched.length,
      wrong: preWrong.length,
      wrongSlugs: preWrong.map((p) => p.slug),
    },
    postFix: {
      exactMatch: postMatched.length,
      mismatch: postFix.length - postMatched.length,
      mismatchSlugs: postFix.filter((p) => !p.match).map((p) => p.slug),
    },
    notablePreFix: notablePre,
  },
  preFixPets: preFix,
  postFixPets: postFix,
}

writeFileSync(outJson, JSON.stringify(report, null, 2))

const md = [
  '# Pet food trust validation',
  '',
  `Generated: ${generatedAt}`,
  '',
  'Live source: per-pet captures in `pet-food-trust-live-pages.json` (SSR food cards). Comparisons resolve `Item #<gameKey>` to catalog display names via `crimsondb-item-keys.json`.',
  '',
  '## Pre-fix (origin/main SQLite vs resolved live capture)',
  '',
  `| Metric | Count |`,
  `|--------|------:|`,
  `| Total pets | ${slugs.length} |`,
  `| Already correct | **${preMatched.length}** |`,
  `| Wrong (needed pipeline fix) | **${preWrong.length}** |`,
  '',
  '### Notable pets (main before fix)',
  '',
  ...notablePre.flatMap((n) => [
    `#### ${n.slug}`,
    `- Main food rows: ${n.mainFoodCount ?? '?'}; live (resolved): ${n.liveFoodCount ?? '?'}`,
    `- Main favorite: ${n.mainFavorite ? `${n.mainFavorite.name} +${n.mainFavorite.points}` : '(none)'}`,
    `- Live favorite: ${n.liveFavorite ? `${n.liveFavorite.name} +${n.liveFavorite.points}` : '(none)'}`,
    `- Match before fix: ${n.match ? 'yes' : 'no'}`,
    '',
  ]),
  '## Post-fix (current SQLite after live-page apply vs resolved live)',
  '',
  `**${postMatched.length} / ${slugs.length}** exact match (foods order, resolved names/points, favorite).`,
  '',
]

writeFileSync(outMd, md.join('\n'))
console.log(JSON.stringify(report.summary, null, 2))