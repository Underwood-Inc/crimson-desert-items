import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function tokenText(token: string | number): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

function mountStatSection(itemId: string) {
  const item = catalog.getItemDetail(itemId)
  if (!item) throw new Error(`missing ${itemId}`)
  const section = item.sections.find(
    (entry) =>
      entry.collection === 'catalog_1' &&
      entry.lineTokens.some((t) => tokenText(t) === 'Health') &&
      entry.lineTokens.some((t) => tokenText(t) === 'Stamina'),
  )
  if (!section) throw new Error(`no mount stat block on ${itemId}`)
  return section
}

describe('mount and pet stat presentation', () => {
  test('Golden Shark stat chips use text kind and stored combat/mobility values', () => {
    const presented = presentSection(mountStatSection('mount-golden-shark'))
    expect(presented.chips.some((c) => c.valueKind === 'price' || c.valueCopper != null)).toBe(
      false,
    )
    expect(presented.chips).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Health', value: '200', valueKind: 'text' }),
        expect.objectContaining({ label: 'Stamina', value: '200', valueKind: 'text' }),
        expect.objectContaining({ label: 'Attack', value: '100', valueKind: 'text' }),
        expect.objectContaining({ label: 'Movement Speed', value: '1', valueKind: 'text' }),
        expect.objectContaining({ label: 'Acceleration', value: '1', valueKind: 'text' }),
        expect.objectContaining({ label: 'Handling', value: '1', valueKind: 'text' }),
        expect.objectContaining({ label: 'Jump Power', value: '1', valueKind: 'text' }),
      ]),
    )
  })

  test('every mount and pet catalog_1 stat block keeps values and marks chips as non-price', () => {
    const offenders: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      if (row.category !== 'mounts' && row.category !== 'pets') continue
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const section of item.sections) {
        if (section.collection !== 'catalog_1') continue
        const tokens = section.lineTokens.map(tokenText)
        if (!tokens.includes('Health') || !tokens.includes('Stamina')) continue
        const presented = presentSection(section)
        if (presented.chips.some((chip) => chip.valueKind === 'price' || chip.valueCopper != null)) {
          offenders.push(`${row.id}: price chip on stat section`)
        }
        for (const label of ['Health', 'Stamina', 'Attack'] as const) {
          const idx = tokens.indexOf(label)
          if (idx < 0) continue
          const stored = tokens[idx + 1]
          if (stored == null) continue
          const chip = presented.chips.find((c) => c.label === label)
          if (chip && chip.value !== String(stored)) {
            offenders.push(`${row.id}: ${label} rendered ${chip.value} stored ${stored}`)
          }
        }
      }
    }
    expect(offenders).toEqual([])
  })
})