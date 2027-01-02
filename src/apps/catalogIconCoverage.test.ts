/** @vitest-environment node */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, test } from 'vitest'
import { auditMissingItemIcons } from '../../scripts/lib/syncItemIcons.mjs'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const dbPath = path.join(repoRoot, 'public/data/crimson-desert-items.sqlite')

const MUST_HAVE_ICONS = [
  { id: 'a-blaze-of-red-blossoms', name: 'A Blaze of Red Blossoms' },
  { id: 'a-certain-plan', name: 'A Certain Plan' },
  { id: 'a-guards-memoir', name: "A Guard's Memoir" },
  { id: 'sunfish', name: 'Sunfish' },
  { id: 'jians-letter', name: "Jian's Letter" },
  { id: 'greymane-cloth-cloak', name: 'Greymane Cloth Cloak' },
  { id: 'propulsion-type-breathing-device', name: 'Propulsion-Type Breathing Device' },
]

describe('catalog icon coverage after build:catalog-database', () => {
  test('sample quest items and overall empty-icon budget', () => {
    const db = new DatabaseSync(dbPath)
    const audit = auditMissingItemIcons(db)
  const report = JSON.parse(
      readFileSync(path.join(repoRoot, 'data/scraped/catalog-unsourceable-icons.json'), 'utf8'),
    )

    for (const sample of MUST_HAVE_ICONS) {
      const row = db.prepare(`SELECT icon FROM items WHERE id = ?`).get(sample.id)
      expect(row?.icon?.trim(), sample.name).toBeTruthy()
      expect(audit.emptyIds, sample.name).not.toContain(sample.id)
    }

    expect(audit.emptyIcon).toBe(report.emptyIconCount)
    expect(audit.emptyIcon).toBeLessThanOrEqual(2)
    expect(audit.missingFile).toBe(0)
    expect(audit.ok + audit.emptyIcon).toBe(audit.total)
  })
})