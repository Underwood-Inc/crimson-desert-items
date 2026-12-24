import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import { mergeItemSections } from '../src/molecules/catalog/sectionMerge.ts'
import { presentSection } from '../src/molecules/catalog/sectionView.ts'
import { knownSellCopperFromQuotes } from '../src/molecules/catalog/knownSellCopper.ts'
import { buildRefinementView } from '../src/molecules/catalog/refinementView.ts'
import { formatEffectLine } from '../src/molecules/catalog/internalCodeLabel.ts'

const outDir = '/opt/cursor/artifacts'
const baseUrl = process.env.PREVIEW_URL ?? 'http://127.0.0.1:4173/'

const db = openNodeSqlite('./public/data/crimson-desert-items.sqlite')
const catalog = new SqliteItemCatalog(db)
const metricsByKey = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

function sectionContext(itemId, item) {
  return {
    scrapedQuotes: catalog.getScrapedPriceQuotes(itemId),
    knownSellCopper: knownSellCopperFromQuotes(
      catalog.getScrapedPriceQuotes(itemId),
      item.sellPrice,
      item.metrics.price?.base ?? null,
    ),
    sellerReadableShops: catalog.getSellerReadableShops(),
    vendorShopAliases: catalog.getVendorShopAliases(),
    vendorFullLines: item.vendorLines,
  }
}

function collectEvidence(itemId) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const ctx = sectionContext(itemId, item)
  const out = { itemId, name: item.name, refinement: [], skills: [], effects: [], soldBy: [], cooldown: null }

  const refinement = buildRefinementView(item, metricsByKey, (name) => catalog.iconForName(name))
  for (const level of refinement.levels) {
    const attack = level.stats.find((s) => /attack/i.test(s.label))
    if (attack || level.statText.length) {
      out.refinement.push({
        level: level.label,
        stats: level.stats.map((s) => `${s.label} ${s.value}`),
        statText: level.statText,
      })
    }
  }

  for (const section of mergeItemSections(item.sections)) {
    const title = section.title.trim()
  const presented = presentSection(section, ctx)
    if (title.includes('Skill')) {
      for (const entry of presented.entries) {
        if (entry.kind === 'chip') {
          const text = entry.chip.value
            ? `${entry.chip.label}: ${entry.chip.value}`
            : entry.chip.label
          out.skills.push(text)
        }
      }
    }
    if (title === 'Sold By') {
      for (const entry of presented.entries) {
        if (entry.kind === 'vendor') {
          const prices = (entry.prices ?? []).map((p) => p.label).join(', ')
          out.soldBy.push(
            `${entry.seller || '—'} at ${entry.shop}${entry.requirement ? ` · ${entry.requirement}` : ''}${prices ? ` · ${prices}` : ''}`,
          )
        }
      }
    }
    for (const chip of presented.chips) {
      if (chip.label === 'Cooldown') {
        out.cooldown = `${chip.label}: ${chip.value}`
      }
    }
  }

  for (const effect of item.effects) {
    out.effects.push(formatEffectLine(effect.name, effect.category))
  }

  return out
}

const itemIds = [
  'cotton-sail',
  'axe-of-the-apocalypse',
  'abyssal-rays',
  'ancient-wrath',
  'azurite',
  'blueprint-ancient-trees-breath-puppy-cushion',
]

const report = itemIds.map(collectEvidence)
await mkdir(outDir, { recursive: true })
await writeFile(`${outDir}/review-evidence.json`, JSON.stringify(report, null, 2))

const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })

async function openItem(id) {
  await page.goto(`${baseUrl}#/${id}`, { waitUntil: 'networkidle', timeout: 120000 })
  await page.waitForTimeout(1500)
}

for (const id of itemIds) {
  await openItem(id)
  await page.screenshot({ path: `${outDir}/built-${id}.png`, fullPage: true })
  console.log('screenshot', id)
}

await browser.close()
console.log('wrote', `${outDir}/review-evidence.json`)