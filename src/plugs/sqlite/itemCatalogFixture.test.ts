import { DatabaseSync } from 'node:sqlite'
import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../../molecules/catalog/queryItems.ts'
import { openNodeSqlite } from './nodeSqlite.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'
import { SqliteItemCatalog } from './itemCatalog.ts'

const dbPath = new URL('../../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname
const schema = openNodeSqlite(dbPath)
  .all<{ sql: string }>(
    `SELECT sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL
     AND name NOT LIKE 'item_search%' AND name != 'sqlite_sequence'`,
  )
  .map((row) => row.sql)

type Row = Record<string, SqlValue>

function memoryCatalog(tables: Record<string, Row[]>, options: { omit?: string[] } = {}) {
  const db = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false })
  for (const sql of schema) {
    if (!options.omit?.some((name) => sql.includes(`TABLE ${name} `))) db.exec(sql)
  }
  for (const [table, rows] of Object.entries(tables)) {
    for (const row of rows) {
      const keys = Object.keys(row)
      db.prepare(`INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map(() => '?').join(',')})`).run(
        ...keys.map((key) => row[key] as never),
      )
    }
  }
  const client: SqlClient = {
    all: <T,>(sql: string, params: SqlValue[] = []) => db.prepare(sql).all(...(params as never[])) as T[],
    get: <T,>(sql: string, params: SqlValue[] = []) => db.prepare(sql).get(...(params as never[])) as T | undefined,
  }
  return new SqliteItemCatalog(client)
}

const item = (id: string, extra: Row = {}): Row => ({ id, name: id, category: 'weapons', ...extra })

const metric = (key: string): Row => ({
  key,
  label: key,
  unit: 'flat',
  metric_group: 'g',
  higher_is_better: 1,
  item_count: 1,
})

const section = (position: number, title: string | null, extra: Row = {}): Row => ({
  record_id: 1,
  item_id: 'a',
  collection: 'c',
  position,
  title,
  ...extra,
})

describe('SqliteItemCatalog metadata guards', () => {
  test('rejects missing schema version and mismatched item counts', () => {
    expect(() => memoryCatalog({}).getMeta()).toThrow('Unsupported schema version: ')
    expect(() => memoryCatalog({ meta: [{ key: 'schema_version', value: '1.0.0' }] , items: [item('a')] }).getMeta()).toThrow(
      'expected 0, found 1',
    )
    const ok = memoryCatalog({
      meta: [
        { key: 'schema_version', value: '1.0.0' },
        { key: 'item_count', value: '1' },
      ],
      items: [item('a')],
    })
    expect(ok.getMeta()).toEqual({ schemaVersion: '1.0.0', itemCount: 1 })
  })
})

describe('SqliteItemCatalog stored JSON decoding', () => {
  const catalog = memoryCatalog({
    items: [
      item('a', {
        buy_price: '1,200',
        sell_price: 12.6,
        abyss_sockets: 2,
        category: 'abyss_gear',
      }),
      item('b', { buy_price: '   ', sell_price: 'not a price' }),
    ],
    item_sections: [
      section(0, '  Notes  ', {
        lines_json: '{"headers":[null,"Head"],"rows":[["r1",null,2],{"cells":["c1"]},{"text":"t1"},{"x":"v1","y":true}]}',
        tables_json: JSON.stringify([
          null,
          { headers: [null, 'H'], rows: [null, { rowClass: 3, cells: [null, 4, 'z'] }, { cells: 'nope' }] },
          { headers: 'nope', rows: 'nope' },
        ]),
        links_json: JSON.stringify([' ', 'Link A', { text: ' Link B ' }, { text: null }, 7]),
      }),
      section(1, null, { lines_json: 'plain text', tables_json: '{}', links_json: '{"text":"solo"}' }),
      section(2, 'Broken', { lines_json: '[null, 5, "  ", "kept"]', tables_json: 'bad[', links_json: 'bad[' }),
      section(3, 'Scalars', { lines_json: '7', tables_json: '[[1,[2]],{}]', links_json: 'null' }),
      section(4, 'Empty', { lines_json: 'null', tables_json: '[]', links_json: '""' }),
    ],
    item_effects: [{ item_id: 'a', position: 0, name: 'Burn', category: null }],
    abyss_preslotted: [{ item_id: 'a', position: 0, name: null, effect: null }],
    refinement_levels: [{ item_id: 'a', level: 1, price: null }],
    refinement_materials: [{ item_id: 'a', level: 1, position: 0, name: 'Ore', quantity: null }],
    item_usable_on: [{ item_id: 'a', equipment_type: 'Helm' }],
    acquisitions: [{ id: 1, item_id: 'a', position: 0, type: 'drop', summary: null, vendor_count: null }],
    acquisition_details: [
      { acquisition_id: 1, kind: 'enemy', position: 0, name: 'Wolf', rate: null, detail: '5%' },
      { acquisition_id: 1, kind: 'enemy', position: 1, name: 'Bear', rate: null, detail: null },
      { acquisition_id: 1, kind: 'material', position: 0, name: 'Hide', quantity: null },
      { acquisition_id: 1, kind: 'vendor', position: 0, name: null },
    ],
    item_crafting_alternatives: [
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g1', alternatives_text: 'Fallback', alternatives_json: '{"a":1}' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g2', alternatives_text: '', alternatives_json: '{"a":1}' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g3', alternatives_text: 'Fallback', alternatives_json: '[null," "]' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g4', alternatives_text: '', alternatives_json: '[]' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g5', alternatives_text: 'Fallback', alternatives_json: 'bad[' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g6', alternatives_text: '', alternatives_json: 'bad[' },
      { record_id: 1, item_id: 'a', recipe_index: 0, group_name: 'g7', alternatives_text: '', alternatives_json: '["Iron",null,"Gold"]' },
    ],
    item_refinement_alternatives: [
      { record_id: 1, item_id: 'a', level: null, alt_label: 'alt', material_name: 'Ore', quantity: null },
    ],
    item_vendors_full: [
      {
        record_id: 1,
        item_id: 'a',
        collection: 'c',
        line_count: 1,
        lines_json: '["Every seller stocks it:","Every seller stocks it:","After the quest","Until dawn","Until you learn","Trust 2 with Hernand","After X Until Y"]',
      },
      {
        record_id: 2,
        item_id: 'a',
        collection: 'c',
        line_count: 1,
        lines_json: '[]',
        tables_json: '["Until your bag is fully expanded"]',
        links_json: '["tail"]',
      },
    ],
  })

  test('flattens nested section payloads into unique lines, tables, and links', () => {
    const detail = catalog.getItemDetail('a')!
    const [notes, untitled, broken, scalars, empty] = detail.sections

    expect(notes!.title).toBe('Notes')
    expect(notes!.lines.slice(0, 6)).toEqual(['Head', 'r1  2', 'c1', 't1', 'v1', 'true'])
    expect(notes!.links).toEqual(['Link A', 'Link B'])
    expect(notes!.tables).toEqual([
      {
        headers: ['', 'H'],
        rows: [
          { rowClass: '3', cells: ['', 4, 'z'] },
          { rowClass: null, cells: [] },
        ],
      },
      { headers: [], rows: [] },
    ])

    expect(untitled!.title).toBe('')
    expect(untitled!.lineTokens).toEqual(['plain text'])
    expect(untitled!.tables).toEqual([])
    expect(untitled!.links).toEqual(['solo'])

    expect(broken!.lineTokens).toEqual([5, 'kept'])
    expect(broken!.tables).toEqual([])
    expect(broken!.links).toEqual([])

    expect(scalars!.lineTokens).toEqual(['7'])
    expect(scalars!.tables).toEqual([
      { headers: [], rows: [] },
      { headers: [], rows: [] },
    ])
    expect(empty!.lines).toEqual([])
    expect(empty!.links).toEqual([])
  })

  test('decodes prices, acquisition details, alternatives, and vendor prose', () => {
    const detail = catalog.getItemDetail('a')!
    expect(detail.buyPrice).toBe(1200)
    expect(detail.sellPrice).toBe(13)
    expect(detail.effects).toEqual([{ name: 'Burn', category: '' }])
    expect(detail.abyssGear).toEqual({ sockets: 2, preSlotted: [{ name: '', effect: '' }] })
    expect(detail.usableOn).toEqual(['Helm'])
    expect(detail.refinement[0]!.materials).toEqual([{ name: 'Ore', quantity: 0 }])
    expect(detail.acquisition[0]).toMatchObject({
      summary: '',
      vendorCount: undefined,
      enemies: [
        { enemy: 'Wolf', rate: '5%' },
        { enemy: 'Bear', rate: '' },
      ],
      materials: [{ name: 'Hide', quantity: 0 }],
      vendors: [],
    })
    expect(detail.craftingAlternatives.map((entry) => entry.names)).toEqual([
      ['Fallback'],
      [],
      ['Fallback'],
      [],
      ['Fallback'],
      [],
      ['Iron', 'Gold'],
    ])
    expect(detail.refinementAlternatives).toEqual([{ label: 'alt', text: 'Ore' }])
    expect(detail.vendorLines.slice(0, 3)).toEqual([
      'Every seller stocks it:',
      'Until your bag is fully expanded',
      'After the quest',
    ])
    expect(detail.vendorLines.filter((line) => line === 'Every seller stocks it:')).toHaveLength(1)
    expect(detail.petMountAcquisition).toBeNull()

    const plain = catalog.getItemDetail('b')!
    expect(plain.buyPrice).toBeNull()
    expect(plain.sellPrice).toBeNull()
    expect(plain.abyssGear).toBeNull()
    expect(plain.usableOn).toBeNull()
    expect(catalog.getItemDetail('missing')).toBeNull()
  })
})

describe('SqliteItemCatalog crafting and scraped quotes', () => {
  const scraped = (id: number, kind: string, currency: string | null, amount = 5): Row => ({
    id,
    item_id: 'a',
    kind,
    amount_text: `${amount}`,
    amount,
    currency,
    vendor_name: null,
  })

  test('ignores unknown currencies and quote kinds, and dedupes vendor quotes', () => {
    const catalog = memoryCatalog({
      items: [item('a')],
      scraped_prices: [
        scraped(1, 'vendor', 'silver'),
        scraped(2, 'buy', 'copper', 6),
        scraped(3, 'sell', 'gold'),
        scraped(4, 'rumour', 'silver'),
        scraped(5, 'listed', null),
      ],
      item_sections: [section(0, 'Sold By', { lines_json: '["Leore","Delesyia Equipment Shop","100"]' })],
      item_vendors_full: [
        { record_id: 1, item_id: 'a', collection: 'c', line_count: 3, lines_json: '["Leore","Delesyia Equipment Shop","100"]' },
      ],
    })
    expect(catalog.getScrapedPriceQuotes('a').map((quote) => quote.kind)).toEqual(['vendor', 'buy'])
    const [entry] = catalog.listCraftingCatalog().items
    expect(entry!.scrapedQuotes.map((quote) => quote.kind)).toEqual(['vendor', 'buy'])
    expect(new Set(entry!.vendorQuotes.map((quote) => `${quote.label}|${quote.value}`)).size).toBe(
      entry!.vendorQuotes.length,
    )
  })

  test('works without a scraped_prices table', () => {
    const catalog = memoryCatalog({ items: [item('a')] }, { omit: ['scraped_prices'] })
    expect(catalog.getScrapedPriceQuotes('a')).toEqual([])
    expect(catalog.listCraftingCatalog().items[0]!.scrapedQuotes).toEqual([])
  })
})

describe('SqliteItemCatalog scales and list ordering', () => {
  const catalog = memoryCatalog({
    items: [
      item('a', { rarity: 'Rare', tier: 't2', subcategory: 'Bow', is_dlc: 1 }),
      item('b', { rarity: '', tier: '', subcategory: '', category: 'mounts' }),
      item('c', { rarity: 'Mythic', tier: 't1', subcategory: 'Axe', is_quest_reward: 1 }),
    ],
    metrics: [metric('atk'), metric('cap'), metric('flat'), metric('none'), metric('only99999')],
    item_metrics: [
      { item_id: 'a', metric_key: 'atk', base_value: 1, max_value: 10 },
      { item_id: 'c', metric_key: 'atk', base_value: 2, max_value: 99999 },
      { item_id: 'a', metric_key: 'flat', base_value: 3, max_value: null },
      { item_id: 'a', metric_key: 'cap', base_value: 0, max_value: 0 },
      { item_id: 'a', metric_key: 'only99999', base_value: 1, max_value: 99999 },
    ],
    item_usable_by: [
      { item_id: 'a', character: 'Oongka' },
      { item_id: 'c', character: 'Kliff' },
    ],
    pet_mount_acquisition: [
      { item_id: 'b', category: 'mounts', name: 'b', acquisition_status: 'specific_source', location_text: 'Vale', acquisition_text: 'Tame it', taming_method: 'Feed' },
      { item_id: 'c', category: 'pets', name: 'c', acquisition_status: 'unknown', location_text: '', acquisition_text: null, taming_method: null },
    ],
  })

  test('prefers refined maxima, falls back to present values, and drops 99999 sentinels', () => {
    const scales = catalog.listMetricScales()
    expect(scales.atk).toEqual({ max: 10, rule: 'max_refined' })
    expect(scales.flat).toEqual({ max: 3, rule: 'max_present' })
    expect(scales.cap).toEqual({ max: null, rule: 'unscalable' })
    expect(scales.none).toEqual({ max: null, rule: 'unscalable' })
    expect(scales.only99999).toEqual({ max: 99999, rule: 'max_refined' })

    const byCategory = catalog.listCategoryMetricScales()
    expect(byCategory.weapons!.flat).toEqual({ max: 3, rule: 'max_present' })
    expect(byCategory.weapons!.cap).toEqual({ max: null, rule: 'unscalable' })
  })

  const ids = (sortKey: string, sortDirection: 'asc' | 'desc' = 'asc') =>
    catalog.queryList({ ...DEFAULT_QUERY, sortKey, sortDirection, metricKey: '' }).map((row) => row.id)

  test.each([
    ['rarity', ['a', 'c', 'b']],
    ['category', ['b', 'a', 'c']],
    ['slot', ['c', 'a', 'b']],
    ['itemType', ['c', 'a', 'b']],
    ['usableBy', ['c', 'a', 'b']],
    ['flags', ['b', 'c', 'a']],
    ['acquisitionStatus', ['b', 'c', 'a']],
    ['locationText', ['b', 'a', 'c']],
    ['acquisitionText', ['b', 'a', 'c']],
    ['tamingMethod', ['b', 'a', 'c']],
    ['name', ['a', 'b', 'c']],
    ['usableOn', ['a', 'b', 'c']],
    ['no-such-column', ['a', 'b', 'c']],
    ['atk', ['a', 'c', 'b']],
  ])('sorts by %s with blanks last', (sortKey, expected) => {
    expect(ids(sortKey)).toEqual(expected)
  })

  test('reverses direction and ranks best-in-slot by metric', () => {
    expect(ids('name', 'desc')).toEqual(['c', 'b', 'a'])
    expect(catalog.queryList({ ...DEFAULT_QUERY, bestInSlot: true, metricKey: '' })).toEqual([])
    const best = catalog.queryList({ ...DEFAULT_QUERY, bestInSlot: true, groupBySlot: true, metricKey: 'atk' })
    expect(best.map((row) => row.id)).toEqual(['c', 'a'])
    expect(best[0]!.petMountAcquisition?.status).toBe('unknown')
  })
})
