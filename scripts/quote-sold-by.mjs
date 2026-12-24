import { knownSellCopperFromQuotes } from '../src/molecules/catalog/knownSellCopper.ts'
import { mergeItemSections } from '../src/molecules/catalog/sectionMerge.ts'
import { presentSection } from '../src/molecules/catalog/sectionView.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const ids = process.argv.slice(2)
if (ids.length === 0) {
  console.error('Usage: node scripts/quote-sold-by.mjs <item-id>...')
  process.exit(1)
}

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function formatEntry(entry) {
  if (entry.kind === 'line') return entry.text
  if (entry.kind === 'vendor') {
    const place =
      entry.seller && entry.shop
        ? `${entry.seller} at ${entry.shop}`
        : entry.seller || entry.shop || ''
    const req = entry.requirement ? ` / ${entry.requirement}` : ''
    const prices = (entry.prices ?? []).map((p) => `${p.label} ${p.priceText}`).join(' / ')
    return [place + req, prices].filter(Boolean).join(' / ')
  }
  return ''
}

for (const id of ids) {
  const item = catalog.getItemDetail(id)
  if (!item) {
    console.log(`\n=== ${id} (missing) ===`)
    continue
  }
  const scraped = catalog.getScrapedPriceQuotes(id)
  const knownSell = knownSellCopperFromQuotes(
    scraped,
    item.sellPrice,
    item.metrics.price?.base ?? null,
  )
  const soldBy =
    mergeItemSections(item.sections).find((s) => s.title === 'Sold By') ??
    { title: 'Sold By', lines: [], tables: [], links: [] }
  const presented = presentSection(soldBy, {
      scrapedQuotes: scraped,
      knownSellCopper: knownSell,
      sellerReadableShops: catalog.getSellerReadableShops(),
      vendorShopAliases: catalog.getVendorShopAliases(),
      vendorFullLines: item.vendorLines,
    },
  )
  console.log(`\n=== ${id} (${item.name}) ===`)
  for (const entry of presented.entries) {
    const line = formatEntry(entry)
    if (line) console.log(line)
  }
}