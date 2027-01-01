import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import {
  isRefinementStatsSection,
  isStatsSection,
  presentStatsSection,
  statsSectionKey,
} from '../molecules/catalog/statsView.ts'
import { formatUserFacingCopy, humanizeStoredStatLabel } from '../molecules/catalog/presentationCopy.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function statsSections(id: string) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing ${id}`)
  return item.sections.filter((section) => isStatsSection(section) && !isRefinementStatsSection(section))
}

describe('stats view', () => {
  test('splits the Acria Sword Stats range into labeled chips', () => {
    const sections = statsSections('acria-sword')
    expect(sections).toHaveLength(1)
    const presented = presentStatsSection(sections[0]!)
    expect(presented.unsplittable).toBe(false)
    expect(presented.chips).toEqual([
      { label: 'Attack', value: '10 → 30', stored: 'Attack 10 → 30' },
      { label: 'Critical Rate', value: 'Lv.1 → Lv.2', stored: 'Critical Rate Lv.1 → Lv.2' },
    ])
    expect(presented.storedLines).toEqual([])
  })

  test('splits the Greymane Cloth Cloak Stats line into labeled chips', () => {
    const sections = statsSections('greymane-cloth-cloak')
    expect(sections).toHaveLength(1)
    const presented = presentStatsSection(sections[0]!)
    expect(presented.chips).toEqual([
      { label: 'Defense', value: '6 → 18', stored: 'Defense 6 → 18' },
      { label: 'Ice Resistance', value: 'Lv 3', stored: 'Ice Resistance Lv 3' },
      { label: 'Stamina Cost', value: '-2%', stored: 'Stamina Cost -2%' },
    ])
  })

  test('treats the two Celestial Transference Stats sections as exact duplicates', () => {
    const sections = statsSections('celestial-transference')
    expect(sections).toHaveLength(2)
    expect(statsSectionKey(sections[0]!)).toBe(statsSectionKey(sections[1]!))
    const presented = presentStatsSection(sections[0]!)
    expect(presented.chips).toEqual([
      { label: 'Stamina Siphon', value: 'Lv 2', stored: 'Stamina Siphon Lv 2' },
    ])
  })

  test('keeps differing Stats sections and reversed stored pairs', () => {
    const sections = statsSections('destruction-i')
    expect(sections.length).toBeGreaterThan(1)
    expect(statsSectionKey(sections[0]!)).not.toBe(statsSectionKey(sections[1]!))
    expect(presentStatsSection(sections[0]!).chips[0]).toMatchObject({ label: 'Attack', value: '1' })
    expect(presentStatsSection(sections[1]!).chips[0]).toMatchObject({ label: 'Attack', value: '1' })
  })

  test('leaves skill prose as stored lines', () => {
    const sections = statsSections('ancient-reckoning')
    const detailed = sections.find((section) => section.lineTokens.length > 1)
    expect(detailed).toBeTruthy()
    const presented = presentStatsSection(detailed!)
    expect(presented.unsplittable).toBe(false)
    expect(presented.storedLines.join(' ')).toContain('Attacks imbued with Wind')
    expect(presented.chips.some((chip) => chip.stored.includes('Attacks imbued'))).toBe(false)
  })

  test('reports any Stats line that cannot be split safely', () => {
    const unsplittable: string[] = []
    for (const item of catalog.queryList(DEFAULT_QUERY)) {
      const detail = catalog.getItemDetail(item.id)
      if (!detail) continue
      for (const section of detail.sections) {
        if (!isStatsSection(section) || isRefinementStatsSection(section)) continue
        const presented = presentStatsSection(section)
        if (presented.unsplittable) unsplittable.push(`${item.id}: ${presented.sourceLines.join(' ')}`)
        const shown = [
          ...presented.chips.map((chip) => `${chip.label} ${chip.value} ${chip.stored}`),
          ...presented.storedLines,
        ].join(' ')
        for (const token of section.lineTokens) {
          const tokenStr = typeof token === 'number' ? String(token) : token.trim()
          if (!tokenStr || presented.unsplittable) continue
          if (shown.includes(tokenStr)) continue
          const polished = formatUserFacingCopy(tokenStr)
          if (polished !== tokenStr && shown.includes(polished)) continue
          if (
            presented.chips.some(
              (chip) =>
                chip.label === humanizeStoredStatLabel(tokenStr) ||
                chip.value === formatUserFacingCopy(tokenStr) ||
                chip.stored.includes(tokenStr),
            )
          ) {
            continue
          }
          if (presented.storedLines.some((line) => line.includes(polished) || line.includes(tokenStr))) {
            continue
          }
          unsplittable.push(`${item.id} dropped ${tokenStr}`)
        }
      }
    }
    expect(unsplittable).toEqual([])
  }, 180_000)
})
