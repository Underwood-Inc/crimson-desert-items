/**
 * Reproducible post-restore transforms for public/data/crimson-desert-items.sqlite.
 * Run after any full DB regenerate; idempotent.
 */
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { applySyncItemIconsFromSource } from './lib/syncItemIcons.mjs'
import { applyPetTrustFoodSections } from './lib/petTrustSections.mjs'
import { applyCatalogItemIntegrity } from './lib/catalogItemIntegrity.mjs'
import { auditCatalogDatabase, summarizeAuditForReport } from './lib/catalogDatabaseAudit.mjs'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const dbPath = fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))

function runNodeScript(scriptName) {
  const result = spawnSync(process.execPath, [`scripts/${scriptName}`], {
    cwd: repoRoot,
    stdio: 'inherit',
  })
  if (result.status !== 0) {
    throw new Error(`${scriptName} failed with status ${result.status}`)
  }
}

const db = new DatabaseSync(dbPath)
const before = summarizeAuditForReport(auditCatalogDatabase(db))

console.log('Catalog database build — before:', JSON.stringify(before, null, 2))

runNodeScript('apply-item-taxonomy.mjs')

const petTrust = applyPetTrustFoodSections(db)
const icons = applySyncItemIconsFromSource(db)
const integrity = applyCatalogItemIntegrity(db, { skipPetTrust: true })

runNodeScript('apply-abyss-gear-usable-on.mjs')

const afterDb = new DatabaseSync(dbPath)
const after = summarizeAuditForReport(auditCatalogDatabase(afterDb))

console.log(
  JSON.stringify(
    {
      steps: {
        petTrustSectionUpdates: petTrust.petTrustSectionUpdates,
        iconsUpdated: icons.updated,
        integritySectionUpdates: integrity.sectionUpdates,
      },
      before,
      after,
      iconsUnmappedFiles: icons.unmappedIconFileCount,
    },
    null,
    2,
  ),
)

if (integrity.unresolvedAfter.length > 0) {
  throw new Error(`Unresolved catalog references: ${integrity.unresolvedAfter.length}`)
}

if (after.unresolvedReferences > 0) {
  throw new Error(`Audit still reports ${after.unresolvedReferences} unresolved references`)
}