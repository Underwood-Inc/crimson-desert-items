/**
 * Resolve th.gl CDN item icons for catalog rows missing icons.
 * Output: data/scraped/thgl-item-icon-manifest.json (commit after review).
 */
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { buildThglIconManifest } from './lib/thglIconManifest.mjs'

const dbPath =
  process.env.CATALOG_DB ??
  fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))

const db = new DatabaseSync(dbPath)
const result = await buildThglIconManifest(db)

console.log(
  JSON.stringify(
    {
      entryCount: result.entryCount,
      unresolvedCount: result.unresolvedCount,
      sampleUnresolved: result.unresolved.slice(0, 15),
    },
    null,
    2,
  ),
)