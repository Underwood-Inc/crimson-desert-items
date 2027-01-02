/**
 * Resolve Item #gameKey tokens and broken catalog item hrefs in the built SQLite DB.
 * Idempotent; rebuilds FTS when sections change.
 */
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import {
  applyCatalogItemIntegrity,
  auditCatalogItemReferences,
} from './lib/catalogItemIntegrity.mjs'

const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))
const db = new DatabaseSync(dbPath)

const itemTotal = db.prepare('SELECT COUNT(*) AS n FROM items').get().n
if (itemTotal !== 7882) {
  throw new Error(`Expected 7882 items, found ${itemTotal}`)
}

const result = applyCatalogItemIntegrity(db)

if (result.unresolvedAfter.length > 0) {
  const keys = [
    ...new Set(
      result.unresolvedAfter
        .filter((entry) => entry.gameKey)
        .map((entry) => entry.gameKey),
    ),
  ]
  throw new Error(
    `Unresolved catalog references after apply (${result.unresolvedAfter.length}): ${JSON.stringify(result.unresolvedAfter.slice(0, 20))}. Game keys searched in data/scraped/crimsondb-item-keys.json: ${keys.join(', ')}`,
  )
}

if (result.sectionUpdates > 0) {
  const rebuild = spawnSync(process.execPath, ['scripts/rebuild-item-search.mjs'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)),
    stdio: 'inherit',
  })
  if (rebuild.status !== 0) {
    throw new Error('rebuild-item-search.mjs failed')
  }
}

const verify = auditCatalogItemReferences(db)
if (verify.issues.length > 0) {
  throw new Error(`Integrity audit failed: ${verify.issues.length} issues remain`)
}

console.log(
  JSON.stringify(
    {
      sectionUpdates: result.sectionUpdates,
      before: result.before,
      after: result.after,
    },
    null,
    2,
  ),
)