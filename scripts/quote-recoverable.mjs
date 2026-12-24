import { mergeItemSections } from '../src/molecules/catalog/sectionMerge.ts'
import { presentSection } from '../src/molecules/catalog/sectionView.ts'
import { knownSellCopperFromQuotes } from '../src/molecules/catalog/knownSellCopper.ts'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'

const ids = process.argv.slice(2)
const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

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
  const section =
    mergeItemSections(item.sections).find((s) => s.title === 'Recoverable Items') ??
    { title: 'Recoverable Items', lines: [], tables: [], links: [] }
  const presented = presentSection(section, {
    scrapedQuotes: scraped,
    knownSellCopper: knownSell,
    recoverable: {
      silverPriceBase: item.metrics.price?.base ?? null,
      vendorQuotes: scraped,
      knownSellCopper: knownSell,
    },
  })
  console.log(`\n=== ${id} Recoverable ===`)
  for (const entry of presented.entries) {
    if (entry.kind === 'line') console.log(entry.text)
    if (entry.kind === 'vendor') {
      const place =
        entry.seller && entry.shop
          ? `${entry.seller} at ${entry.shop}`
          : entry.seller || entry.shop || ''
      const prices = (entry.prices ?? []).map((p) => `${p.label} ${p.priceText}`).join(' / ')
      console.log([place, prices].filter(Boolean).join(' / '))
    }
  }
}