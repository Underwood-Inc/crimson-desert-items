/**
 * Reproducible post-restore transforms for public/data/crimson-desert-items.sqlite.
 * Run after any full DB regenerate; idempotent.
 */
import { spawnSync } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { applyThglItemIconsFromManifest } from './lib/fetchItemIcons.mjs'
import {
  applySyncItemIconsFromSource,
  applyVariantItemIcons,
  applyVariantStemIcons,
} from './lib/syncItemIcons.mjs'
import { applyPetTrustFoodSections } from './lib/petTrustSections.mjs'
import { applyCatalogItemIntegrity } from './lib/catalogItemIntegrity.mjs'
import { applyCoreFieldsFromSource } from './lib/applyCoreFieldsFromSource.mjs'
import { applyCatalog2IconsFromCrimsonDesert } from './lib/fetchCatalog2Icons.mjs'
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

const coreFields = applyCoreFieldsFromSource(db)
const thglIcons = await applyThglItemIconsFromManifest(db)
const catalog2Icons = await applyCatalog2IconsFromCrimsonDesert(db)
const variantIcons = applyVariantItemIcons(db)
const variantStemIcons = applyVariantStemIcons(db)
const icons = applySyncItemIconsFromSource(db)
const integrity = applyCatalogItemIntegrity(db, { skipPetTrust: true })
/** After integrity so Item # → name resolution does not overwrite live-page food rows. */
const petTrust = applyPetTrustFoodSections(db)

runNodeScript('apply-abyss-gear-usable-on.mjs')
runNodeScript('write-catalog-unsourceable-icons.mjs')
runNodeScript('write-catalog-core-field-verification.mjs')

const afterDb = new DatabaseSync(dbPath)
const after = summarizeAuditForReport(auditCatalogDatabase(afterDb))

console.log(
  JSON.stringify(
    {
      steps: {
        coreFieldUpdates: coreFields.coreFieldUpdates,
        petTrustSectionUpdates: petTrust.petTrustSectionUpdates,
        thglIconsDownloaded: thglIcons.downloaded ?? 0,
        thglIconsDbUpdated: thglIcons.updated ?? 0,
        thglIconsFailed: thglIcons.failedCount ?? 0,
        catalog2IconsDownloaded: catalog2Icons.downloaded ?? 0,
        catalog2IconsDbUpdated: catalog2Icons.updated ?? 0,
        catalog2IconsFailed: catalog2Icons.failedCount ?? 0,
        variantIconsUpdated: variantIcons.updated,
        variantStemIconsUpdated: variantStemIcons.updated,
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