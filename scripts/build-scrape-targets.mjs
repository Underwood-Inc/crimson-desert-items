import { writeFileSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { SqliteItemCatalog } from '../src/plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../src/plugs/sqlite/nodeSqlite.ts'
import { collectRecipes } from '../src/molecules/catalog/craftingCost.ts'

const OUT = new URL('../data/scraped/scrape-target-names.json', import.meta.url).pathname
mkdirSync(dirname(OUT), { recursive: true })

const dbPath = new URL('../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const catalog = new SqliteItemCatalog(openNodeSqlite(dbPath))
const input = catalog.listCraftingCatalog()
const recipes = collectRecipes(input)
const byId = new Map(input.items.map((i) => [i.id, i]))
const names = new Set()

for (const [itemId, list] of recipes) {
  const item = byId.get(itemId)
  if (item?.name) names.add(item.name)
  for (const recipe of list) {
    for (const ing of recipe.ingredients) {
      if (ing.kind === 'material') names.add(ing.name)
      else ing.names.forEach((n) => names.add(n))
    }
  }
}

writeFileSync(OUT, JSON.stringify([...names].sort(), null, 2))
console.log(JSON.stringify({ count: names.size, out: OUT }, null, 2))