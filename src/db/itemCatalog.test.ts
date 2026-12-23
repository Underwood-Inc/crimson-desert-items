import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY } from '../data/queryItems.ts'
import { ItemCatalog } from './itemCatalog.ts'
import { openNodeSqlite } from './nodeSqlite.ts'
import { compileFtsQuery } from './searchSql.ts'

const dbPath = new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url)
  .pathname

const catalog = new ItemCatalog(openNodeSqlite(dbPath))

describe('SQLite item catalog', () => {
  it('opens the real database with 7882 items and 66 metrics', () => {
    expect(catalog.getMeta()).toEqual({ schemaVersion: '1.0.0', itemCount: 7882 })
    expect(catalog.listMetrics()).toHaveLength(66)
    expect(catalog.queryList(DEFAULT_QUERY)).toHaveLength(7882)
  })

  it('picks an existing item icon for every category that has one', () => {
    const icons = catalog.listCategoryIcons()
    expect(Object.keys(icons).sort()).toEqual(catalog.listCategories().slice().sort())
    expect(Object.values(icons).every((icon) => icon == null || icon.startsWith('icons/'))).toBe(true)
    expect(icons.weapons).toBeTruthy()
    expect(icons.mounts).toBeTruthy()
    expect(icons.pets).toBeTruthy()
  })

  it('reads each metric scale from stored refined maxima', () => {
    const scales = catalog.listMetricScales()
    expect(scales.attack).toEqual({ max: 64, rule: 'max_refined' })
    expect(scales.defense).toEqual({ max: 120, rule: 'max_refined' })
    expect(scales.price).toEqual({ max: 905934, rule: 'max_refined' })
    expect(scales.sockets).toEqual({ max: 5, rule: 'max_refined' })
    expect(scales.criticalRate).toEqual({ max: 10, rule: 'max_refined' })
    expect(Object.values(scales).every((scale) => scale.rule !== 'unscalable')).toBe(true)
    expect(catalog.listCategoryMetricScales().weapons?.attack).toEqual({ max: 64, rule: 'max_refined' })
  })

  it('filters by category, character, DLC, and quest reward in SQL', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      category: 'weapons',
      character: 'Damiane',
      dlc: 'base',
      quest: 'quest',
    })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.category === 'weapons')).toBe(true)
    expect(rows.every((row) => row.usableBy.length === 0 || row.usableBy.includes('Damiane'))).toBe(
      true,
    )
    expect(rows.every((row) => !row.isDlc && row.isQuestReward)).toBe(true)
  })

  it('sorts by any metric using max refined values', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'attack',
      sortKey: 'attack',
      sortDirection: 'desc',
      valueSource: 'max',
    })
    const valued = rows.filter((row) => row.metricMax != null)
    expect(valued.length).toBeGreaterThan(10)
    for (let index = 1; index < valued.length; index += 1) {
      const previous = valued[index - 1]?.metricMax ?? 0
      const current = valued[index]?.metricMax ?? 0
      expect(previous).toBeGreaterThanOrEqual(current)
    }
    expect(rows.at(-1)?.metricMax).toBeNull()
  })

  it('ranks best-in-slot items for the chosen metric', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'criticalRate',
      bestInSlot: true,
      groupBySlot: false,
      valueSource: 'max',
    })
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((row) => row.metricMax != null)).toBe(true)
    expect((rows[0]?.metricMax ?? 0) >= (rows[1]?.metricMax ?? 0)).toBe(true)
  })

  it('drives item_search with parser phrases, AND, OR, and prefixes', () => {
    expect(compileFtsQuery('"Bekker Axe"')).toBe('"bekker axe"')
    expect(compileFtsQuery('bek*')).toBe('bek*')
    expect(compileFtsQuery('axe | sword')).toBe('("axe" OR "sword")')

    const exact = catalog.queryList({ ...DEFAULT_QUERY, search: '"Bekker Axe"' })
    expect(exact.some((row) => row.id === 'bekker-axe')).toBe(true)

    const prefix = catalog.queryList({ ...DEFAULT_QUERY, search: 'bek*' })
    expect(prefix.some((row) => row.name.startsWith('Bekker'))).toBe(true)

    const either = catalog.queryList({ ...DEFAULT_QUERY, search: 'bekker-axe | bekker-bow' })
    expect(either.some((row) => row.id === 'bekker-axe')).toBe(true)
    expect(either.some((row) => row.id === 'bekker-bow')).toBe(true)

    const recipe = catalog.queryList({ ...DEFAULT_QUERY, search: 'iron ore' })
    expect(recipe.some((row) => row.id === 'bekker-axe')).toBe(true)
  })

  it('searches every textual item field through the parser', () => {
    const byMetricKey = catalog.queryList({ ...DEFAULT_QUERY, search: 'staminaSiphon' })
    expect(byMetricKey).toHaveLength(4)
    expect(byMetricKey.every((row) => row.metrics.staminaSiphon != null)).toBe(true)

    const byMetricGroup = catalog.queryList({ ...DEFAULT_QUERY, search: 'offense_bonus' })
    expect(byMetricGroup.length).toBeGreaterThan(0)

    const byUnit = catalog.queryList({ ...DEFAULT_QUERY, search: 'per_sec' })
    expect(byUnit.length).toBeGreaterThan(0)

    const byEffectCategory = catalog.queryList({ ...DEFAULT_QUERY, search: 'gathering_crafting' })
    expect(byEffectCategory.length).toBeGreaterThan(0)

    const byAcquisitionType = catalog.queryList({ ...DEFAULT_QUERY, search: 'world_location' })
    expect(byAcquisitionType.length).toBeGreaterThan(0)

    const byStation = catalog.queryList({ ...DEFAULT_QUERY, search: 'WitchCraft' })
    expect(byStation.some((row) => row.id === 'stamina-transference')).toBe(true)

    const byAbyss = catalog.queryList({ ...DEFAULT_QUERY, search: 'Shockward' })
    expect(byAbyss.some((row) => row.id === 'ashad-plate-armor')).toBe(true)

    const byRefineStat = catalog.queryList({ ...DEFAULT_QUERY, search: 'criticalRate' })
    expect(byRefineStat.length).toBeGreaterThan(0)

    const byDetailKind = catalog.queryList({ ...DEFAULT_QUERY, search: 'salvage_item' })
    expect(byDetailKind.length).toBeGreaterThan(0)

    const phraseAndPrefix = catalog.queryList({
      ...DEFAULT_QUERY,
      search: '"Stamina Siphon" staminaS*',
    })
    expect(phraseAndPrefix).toHaveLength(4)
  })

  it('sorts rarity by Common through Legendary and keeps unrated items last', () => {
    const ascending = catalog.queryList({
      ...DEFAULT_QUERY,
      sortKey: 'rarity',
      sortDirection: 'asc',
    })
    const descending = catalog.queryList({
      ...DEFAULT_QUERY,
      sortKey: 'rarity',
      sortDirection: 'desc',
    })
    const order = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary']
    const rank = (rarity: string | null) => (rarity ? order.indexOf(rarity) : order.length)
    for (let index = 1; index < ascending.length; index += 1) {
      expect(rank(ascending[index - 1]?.rarity ?? null)).toBeLessThanOrEqual(
        rank(ascending[index]?.rarity ?? null),
      )
    }
    expect(ascending[0]?.rarity).toBe('Common')
    expect(ascending.at(-1)?.rarity).toBeNull()
    expect(descending[0]?.rarity).toBe('Legendary')
    expect(descending.at(-1)?.rarity).toBeNull()
  })

  it('sorts by a metric chosen as the sort key', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'defense',
      sortKey: 'defense',
      sortDirection: 'desc',
      valueSource: 'max',
    })
    const valued = rows.filter((row) => row.metrics.defense != null)
    expect(valued.length).toBeGreaterThan(10)
    for (let index = 1; index < valued.length; index += 1) {
      expect(valued[index - 1]?.metrics.defense?.max ?? 0).toBeGreaterThanOrEqual(
        valued[index]?.metrics.defense?.max ?? 0,
      )
    }
  })

  it('lists only the items that have Stamina Siphon for best in slot', () => {
    const rows = catalog.queryList({
      ...DEFAULT_QUERY,
      metricKey: 'staminaSiphon',
      sortKey: 'staminaSiphon',
      sortDirection: 'desc',
      valueSource: 'max',
      bestInSlot: true,
      groupBySlot: true,
    })
    expect(rows).toHaveLength(4)
    expect(rows.every((row) => row.metrics.staminaSiphon != null)).toBe(true)
    expect(rows.some((row) => row.name === 'Celestial Transference')).toBe(true)
    expect(Math.max(...rows.map((row) => row.metrics.staminaSiphon?.max ?? 0))).toBe(2)
  })

  it('loads tooltip details from related SQLite tables', () => {
    const item = catalog.getItemDetail('bekker-axe')
    expect(item?.name).toBe('Bekker Axe')
    expect(item?.icon).toMatch(/^icons\/.+\.webp$/)
    expect(item?.metrics.attack?.max).toBeGreaterThan(0)
    expect(item?.refinement.length).toBeGreaterThan(1)
    expect(item?.acquisition.length).toBeGreaterThan(0)
  })

  it('loads restored descriptions and additive item fields verbatim', () => {
    const item = catalog.getItemDetail('acria-sword')
    expect(item?.description).toBe(
      'A mysterious curved sword imbued with a radiant golden glow. Much like the history of the Crimson Desert, shrouded in mystery to outsiders, this weapon is equally enigmatic. Its ornate patterns and bizarre embellishments suggest the blade was forged for ritualistic purposes.',
    )
    expect(item?.descriptions.length).toBeGreaterThan(0)
    expect(item?.descriptions.every((entry) => entry.text === item.description)).toBe(true)
    expect(item?.sections.length).toBeGreaterThan(0)
    expect(item?.sections.some((section) => section.lines.some((line) => line.includes('{')))).toBe(false)
    expect(item?.buyPrice).toBe('1,170.00')
    expect(item?.sourceLabel).toBe('Loot')

    const described = catalog.queryList({ ...DEFAULT_QUERY, search: '"radiant golden glow"' })
    expect(described.some((row) => row.id === 'acria-sword')).toBe(true)
  })

  it('joins 208 pet and mount acquisition rows with the stored status counts', () => {
    expect(catalog.getPetMountAcquisitionStats()).toEqual({
      rows: 208,
      specificSource: 163,
      genericTamingOnly: 27,
      unknown: 18,
      petsSpecific: 107,
      mountsSpecific: 56,
      petsGeneric: 15,
      mountsGeneric: 12,
      mountsUnknown: 18,
    })
    const bear = catalog.getItemDetail('mount-bear')
    expect(bear?.petMountAcquisition?.status).toBe('specific_source')
    expect(bear?.petMountAcquisition?.locationText).toContain('Greenfield Highlands')
    const unknown = catalog.getItemDetail('mount-buffalo')
    expect(unknown?.petMountAcquisition?.status).toBe('unknown')
    expect(unknown?.petMountAcquisition?.locationText).toBeNull()
  })

  it('finds Bear from the stored Greenfield Highlands location text', () => {
    const rows = catalog.queryList({ ...DEFAULT_QUERY, search: '"Greenfield Highlands"' })
    expect(rows.some((row) => row.id === 'mount-bear')).toBe(true)
    expect(rows.find((row) => row.id === 'mount-bear')?.petMountAcquisition?.locationText).toContain(
      'Greenfield Highlands',
    )
  })
})
