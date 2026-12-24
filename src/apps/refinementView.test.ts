import { describe, expect, test } from 'vitest'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { buildRefinementView } from '../molecules/catalog/refinementView.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)
const metrics = new Map(catalog.listMetrics().map((metric) => [metric.key, metric]))

function view(id: string) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing ${id}`)
  return buildRefinementView(item, metrics, (name) => catalog.iconForName(name))
}

describe('refinement view', () => {
  test('builds one Acria Sword gauge with +3 materials, price, and the duplicate-gear alternative', () => {
    const model = view('acria-sword')
    expect(model.kind).toBe('gauge')
    expect(model.minLevel).toBe(0)
    expect(model.maxLevel).toBe(10)
    const plus3 = model.levels.find((level) => level.level === 3)
    expect(plus3?.label).toBe('+3')
    expect(plus3?.reachedFrom).toBe('+2')
    expect(plus3?.stats.some((stat) => stat.label === 'Attack' && stat.value === '16')).toBe(true)
    expect(plus3?.materials.map((chip) => `${chip.quantity} ${chip.name}`)).toEqual(
      expect.arrayContaining(['4× Iron Ore', '2× Copper Ore']),
    )
    expect(plus3?.price).toBe('1422')
    expect(plus3?.alternatives.some((alternative) => alternative.label === '+1 alt')).toBe(true)
    expect(plus3?.alternatives.some((alternative) => alternative.chips.some((chip) => chip.name.includes('Acria Sword')))).toBe(true)
    expect(plus3?.statText).toEqual([])
    expect(plus3?.materialText).toEqual([])
    expect(plus3?.alternatives.every((alternative) => alternative.stored.length === 0)).toBe(true)
    expect(plus3?.storedLevels).toContain('3')
    const plus10 = model.levels.find((level) => level.level === 10)
    expect(plus10?.statText).toEqual([])
    expect(plus10?.materialText).toEqual([])
    expect(plus10?.priceSilver).toBe(28675)
    expect(plus10?.extra.filter((text) => text === '28675')).toEqual([])
    expect(plus10?.storedLevels).toContain('10')
    expect(model.altLevels).toEqual(expect.arrayContaining([1, 2, 3, 4]))
    expect(model.artifactLevel).toBe(5)
    expect(model.curves.some((curve) => curve.label === 'Attack')).toBe(true)
    expect(model.curves.some((curve) => curve.label === 'Silver Price')).toBe(true)
  })

  test('keeps the Greymane Cloth Cloak unique stored stats as labeled chips', () => {
    const model = view('greymane-cloth-cloak')
    const plus8 = model.levels.find((level) => level.level === 8)
    expect(plus8?.stats.some((stat) => stat.label === 'Defense' && stat.value === '14')).toBe(true)
    expect(plus8?.stats.some((stat) => stat.label === 'Ice Resistance' && stat.value === 'Lv 3')).toBe(true)
    expect(plus8?.stats.some((stat) => stat.label === 'Stamina Cost' && stat.value === '-4%')).toBe(true)
    expect(plus8?.statText).toEqual([])
    expect(plus8?.materials.map((chip) => chip.name)).toEqual(
      expect.arrayContaining(['Cloth Piece', 'Fleece', 'Ivory', 'Long Hair Hide', 'Abyss Artifact']),
    )
  })

  test('keeps Ancient Shell Ring perk text and or-options as chips', () => {
    const model = view('ancient-shell-ring')
    const plus5 = model.levels.find((level) => level.level === 5)
    expect(plus5?.stats.some((stat) => stat.label === 'Stamina Regen' && stat.value === '+2%')).toBe(true)
    expect(plus5?.statText).toEqual([])
    const plus1 = model.levels.find((level) => level.level === 1)
    expect(plus1?.alternatives.length).toBeGreaterThan(1)
    expect(plus1?.alternatives.some((alternative) => alternative.chips.some((chip) => chip.quantity === 'x2'))).toBe(true)
    expect(model.leftover).toContain('Fusion')
  })

  test('keeps disagreeing Kuku Ice-Resistant Armor material lists visually separable', () => {
    const model = view('kuku-ice-resistant-armor')
    const plus5 = model.levels.find((level) => level.level === 5)
    expect(plus5?.materials.some((chip) => chip.name === 'Core of Exaltation')).toBe(true)
    expect(plus5?.materials.some((chip) => chip.name === 'altation')).toBe(false)
    expect((plus5?.materialSets.length ?? 0) > 1).toBe(true)
    expect(plus5?.alternatives.some((alternative) => alternative.chips.length === 1)).toBe(true)
  })

  test('shows a +0-only refinement without a gauge', () => {
    const model = view('celestial-transference')
    expect(model.kind).toBe('single')
    expect(model.singleLabel).toBe('+0')
    expect(model.singleText.join(' ')).toContain('Stamina Siphon Lv 2')
  })
})
