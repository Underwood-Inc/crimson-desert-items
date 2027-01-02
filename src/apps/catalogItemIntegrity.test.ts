import { DatabaseSync } from 'node:sqlite'
import { describe, expect, test } from 'vitest'

const DB_PATH = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname

describe('catalog SQLite item reference integrity', () => {
  test('zero unresolved item tokens and catalog item hrefs', async () => {
    const mod = await import('../../scripts/lib/catalogItemIntegrity.mjs')
    const db = new DatabaseSync(DB_PATH, { readOnly: true })
    const { issues } = mod.auditCatalogItemReferences(db)
    expect(issues).toEqual([])
  })

  test('game item keys and raw source records are covered by items table', async () => {
    const auditMod = await import('../../scripts/lib/catalogDatabaseAudit.mjs')
    const db = new DatabaseSync(DB_PATH, { readOnly: true })
    const audit = auditMod.auditCatalogDatabase(db)
    expect(audit.gameKeysMissing).toEqual([])
    expect(audit.orphanSourceItemIds).toEqual([])
    expect(audit.itemCount).toBe(audit.rawDistinctItemIds)
  })
})