import { sortAbyssUsableOn } from '../../atoms/abyssUsableOn.ts'
import { categoryLabel, itemTypeLabel, slotLabel } from '../../molecules/catalog/categoryLabels.ts'
import type { Acquisition, AbyssUsableOn, ItemRecord } from '../../atoms/itemRecord.ts'
import type { ItemQuery } from '../../atoms/catalogQuery.ts'
import type { ListItem } from '../../atoms/catalogList.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'
import type { MetricUnit } from '../../atoms/metricUnit.ts'
import type { MetricValue } from '../../atoms/metricValue.ts'
import { COLUMN_SORT_KEYS } from '../../atoms/catalogQuery.ts'
import { parseVendorPriceQuotes } from '../../molecules/catalog/craftingCost.ts'
import { dedupeListedQuotes } from '../../molecules/catalog/dedupeListedQuotes.ts'
import { filterRedundantStoredVendorQuotes } from '../../molecules/catalog/filterRedundantVendorQuotes.ts'
import { scrapedPriceLabel } from '../../molecules/catalog/scrapedQuotePresentation.ts'
import type {
  CraftingCatalogInput,
  ScrapedPriceQuote,
  VendorPriceQuote,
} from '../../atoms/craftingCatalog.ts'
import type { CatalogFacetSnapshot } from '../../atoms/catalogFacets.ts'
import { buildCatalogFilterSql } from './catalogFilterSql.ts'
import { queryFacetSnapshotAggregated } from './facetSnapshotAggregate.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'
import type { ItemCatalog } from '../../sockets/ItemCatalog.ts'
import { buildSellerReadableShopIndex } from '../../molecules/catalog/sellerReadableShopIndex.ts'
import { buildVendorShopAliasIndex } from '../../molecules/catalog/vendorShopAliasIndex.ts'
import { collectNameWords, NameWordFuzzyIndex } from '../../molecules/search/nameWordFuzzy.ts'
import { sortItemsByFuzzyRank } from '../../molecules/search/searchFuzzyRank.ts'
import {
  buildSingleTermTextSearch,
  compileSearchWithFuzzy,
  type FuzzySearchAssist,
} from './searchSql.ts'

interface CatalogMeta {
  schemaVersion: string
  itemCount: number
}

interface ItemRow {
  id: string
  name: string
  category: string
  subcategory: string | null
  rarity: string | null
  tier: string | null
  icon: string | null
  is_dlc: number
  is_quest_reward: number
  metric_base: number | null
  metric_max: number | null
  usable_by: string | null
  usable_on: string | null
  acquisition_status: string | null
  location_text: string | null
  acquisition_text: string | null
  taming_method: string | null
}

function asNullableNumber(value: SqlValue | undefined): number | null {
  if (value == null) return null
  return typeof value === 'number' ? value : Number(value)
}

function uniqueLines(lines: string[]): string[] {
  const seen = new Set<string>()
  const unique: string[] = []
  for (const line of lines) {
    const text = line.trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    unique.push(text)
  }
  return unique
}

function splitCsv(value: string | null): string[] {
  if (!value) return []
  return value.split(',').map((part) => part.trim()).filter(Boolean)
}

function parseListUsableOn(category: string, csv: string | null): AbyssUsableOn {
  if (category !== 'abyss_gear') return null
  const values = splitCsv(csv)
  if (values.length === 0) return null
  return sortAbyssUsableOn(values)
}

function storedText(value: unknown): string[] {
  if (value == null || value === '') return []
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return [String(value)]
  }
  if (Array.isArray(value)) {
    if (value.every((entry) => entry == null || typeof entry !== 'object')) {
      const line = value.map((entry) => (entry == null ? '' : String(entry))).join(' ').trim()
      return line ? [line] : []
    }
    return value.flatMap((entry) => storedText(entry))
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (Array.isArray(record.rows)) {
      const headers = Array.isArray(record.headers)
        ? [record.headers.map((cell) => (cell == null ? '' : String(cell))).join(' ').trim()].filter(Boolean)
        : []
      return [...headers, ...record.rows.flatMap((row) => storedText(row))]
    }
    if (Array.isArray(record.cells)) {
      return storedText(record.cells)
    }
    if (typeof record.text === 'string' && record.text.trim()) {
      return [record.text]
    }
    return Object.values(record).flatMap((entry) => storedText(entry))
  }
  return []
}

function parseAlternativeNames(value: string, fallback: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return fallback ? [fallback] : []
    const names = parsed.map((entry) => (entry == null ? '' : String(entry))).filter((entry) => entry.trim() !== '')
    return names.length > 0 ? names : fallback ? [fallback] : []
  } catch {
    return fallback ? [fallback] : []
  }
}

function readCopperColumn(value: unknown): number | null {
  if (value == null) return null
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value)
  const trimmed = String(value).trim()
  if (!trimmed) return null
  const parsed = Number(trimmed.replace(/,/g, ''))
  return Number.isFinite(parsed) ? Math.round(parsed) : null
}

function parseStoredLines(value: string | null): string[] {
  if (!value) return []
  try {
    return storedText(JSON.parse(value) as unknown)
  } catch {
    return [value]
  }
}

export type StoredLineToken = string | number

function storedTokenText(token: StoredLineToken): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

function parseStoredTokens(value: string | null): StoredLineToken[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return parseStoredLines(value)
    return parsed
      .map((entry) => {
        if (entry == null) return ''
        if (typeof entry === 'number' && Number.isFinite(entry)) return entry
        const text = String(entry)
        return text.trim() === '' ? '' : text
      })
      .filter((entry) => entry !== '')
  } catch {
    return [value]
  }
}

function parseStoredTableCell(cell: unknown): string | number {
  if (cell == null) return ''
  if (typeof cell === 'number' && Number.isFinite(cell)) return cell
  return String(cell)
}

function parseStoredTables(
  value: string | null,
): Array<{ headers: string[]; rows: Array<{ rowClass: string | null; cells: Array<string | number> }> }> {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.flatMap((entry) => {
      if (!entry || typeof entry !== 'object') return []
      const record = entry as { headers?: unknown; rows?: unknown }
      const headers = Array.isArray(record.headers) ? record.headers.map((cell) => (cell == null ? '' : String(cell))) : []
      const rows = Array.isArray(record.rows)
        ? record.rows.flatMap((row) => {
            if (!row || typeof row !== 'object') return []
            const item = row as { rowClass?: unknown; cells?: unknown }
            const cells = Array.isArray(item.cells) ? item.cells.map((cell) => parseStoredTableCell(cell)) : []
            return [{ rowClass: item.rowClass == null ? null : String(item.rowClass), cells }]
          })
        : []
      return [{ headers, rows }]
    })
  } catch {
    return []
  }
}

function parseFoodTrustLinksJson(
  value: string | null,
  title: string,
): { links: string[]; foodTrustHeaderFavorite?: { name: string; points: number } | null } {
  if (title !== "Food's Trust Points" || !value) {
    return { links: parseStoredLinks(value) }
  }
  try {
    const parsed = JSON.parse(value) as unknown
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      'rows' in parsed &&
      Array.isArray((parsed as { rows: unknown }).rows)
    ) {
      const record = parsed as {
        favorite?: { name?: string; points?: number } | null
        rows: unknown[]
      }
      const fav =
        record.favorite?.name && typeof record.favorite.points === 'number'
          ? { name: record.favorite.name, points: record.favorite.points }
          : null
      return { links: parseStoredLinks(JSON.stringify(record.rows)), foodTrustHeaderFavorite: fav }
    }
  } catch {
    /* fall through */
  }
  return { links: parseStoredLinks(value) }
}

function parseStoredLinks(value: string | null): string[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    if (!Array.isArray(parsed)) return parseStoredLines(value)
    return parsed.flatMap((entry) => {
      if (typeof entry === 'string') {
        if (entry === '') return ['']
        return entry.trim() ? [entry] : []
      }
      if (entry && typeof entry === 'object' && 'text' in entry) {
        const text = String((entry as { text: unknown }).text ?? '').trim()
        return text ? [text] : []
      }
      return []
    })
  } catch {
    return []
  }
}

function metricColumn(source: ItemQuery['valueSource']): 'base_value' | 'max_value' {
  return source === 'base' ? 'base_value' : 'max_value'
}

export class SqliteItemCatalog implements ItemCatalog {
  private readonly db: SqlClient
  private metricKeys: Set<string> | null = null
  private metricsByItem: Map<string, Record<string, MetricValue>> | null = null
  private sellerReadableShops: ReadonlyMap<string, string> | null = null
  private vendorShopAliases: ReadonlyMap<string, string> | null = null
  private fuzzyAssist: FuzzySearchAssist | null = null
  private nameWordFuzzyIndex: NameWordFuzzyIndex | null = null
  private readonly termExactMatchMemo = new Map<string, boolean>()

  constructor(db: SqlClient) {
    this.db = db
  }

  private loadNameWordFuzzyIndex(): NameWordFuzzyIndex {
    if (!this.nameWordFuzzyIndex) {
      const names = this.db.all<{ name: string }>('SELECT name FROM items')
      this.nameWordFuzzyIndex = new NameWordFuzzyIndex(collectNameWords(names.map((row) => row.name)))
    }
    return this.nameWordFuzzyIndex
  }

  getNameWordFuzzyIndex(): NameWordFuzzyIndex {
    return this.loadNameWordFuzzyIndex()
  }

  getFuzzySearchAssist(): FuzzySearchAssist {
    if (!this.fuzzyAssist) {
      const nameIndex = this.loadNameWordFuzzyIndex()
      this.fuzzyAssist = {
        findFuzzyNameWords: (term) => nameIndex.findFuzzyNameWords(term),
        termHasExactSearchMatch: (term) => this.termHasExactSearchMatch(term),
      }
    }
    return this.fuzzyAssist
  }

  private termHasExactSearchMatch(term: string): boolean {
    const key = term.toLowerCase()
    const cached = this.termExactMatchMemo.get(key)
    if (cached !== undefined) return cached
    const fragment = buildSingleTermTextSearch(term)
    if (!fragment) {
      this.termExactMatchMemo.set(key, false)
      return false
    }
    const row = this.db.get<{ ok: number }>(
      `SELECT 1 AS ok FROM items i WHERE (${fragment.sql}) LIMIT 1`,
      fragment.params,
    )
    const hit = Boolean(row)
    this.termExactMatchMemo.set(key, hit)
    return hit
  }

  private compiledSearch(searchText: string) {
    return compileSearchWithFuzzy(searchText, this.getFuzzySearchAssist())
  }

  getMeta(): CatalogMeta {
    const rows = this.db.all<{ key: string; value: string }>('SELECT key, value FROM meta')
    const meta = new Map(rows.map((row) => [row.key, row.value]))
    const schemaVersion = meta.get('schema_version') ?? ''
    const itemCount = Number(meta.get('item_count') ?? '0')
    if (schemaVersion !== '1.0.0') {
      throw new Error(`Unsupported schema version: ${schemaVersion}`)
    }
    const actual = this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM items')
    if (!actual || actual.n !== itemCount) {
      throw new Error(`Item count mismatch: expected ${itemCount}, found ${actual?.n ?? 0}.`)
    }
    return { schemaVersion, itemCount }
  }

  iconForName(name: string): string | null {
    const row = this.db.get<{ icon: string | null }>(
      `SELECT icon FROM items WHERE name = ? AND icon IS NOT NULL AND icon != '' LIMIT 1`,
      [name],
    )
    return row?.icon ?? null
  }

  itemIdForMaterialName(name: string): string | null {
    const row = this.db.get<{ id: string }>(
      `SELECT id FROM items
       WHERE name = ?
       ORDER BY CASE WHEN category = 'materials' THEN 0 ELSE 1 END, id
       LIMIT 1`,
      [name],
    )
    return row?.id ?? null
  }

  listCategories(): string[] {
    return this.db
      .all<{ key: string }>('SELECT key FROM categories ORDER BY key')
      .map((row) => row.key)
  }

  listCategoryIcons(): Record<string, string | null> {
    const icons: Record<string, string | null> = {}
    for (const category of this.listCategories()) {
      icons[category] = null
    }
    const rows = this.db.all<{ category: string; icon: string }>(
      `SELECT category, icon
       FROM items
       WHERE icon IS NOT NULL AND icon != ''
       ORDER BY category, name`,
    )
    for (const row of rows) {
      if (icons[row.category] == null) {
        icons[row.category] = row.icon
      }
    }
    return icons
  }

  listSlotIcons(): Record<string, string | null> {
    const icons: Record<string, string | null> = {}
    const rows = this.db.all<{ category: string; subcategory: string | null; icon: string }>(
      `SELECT category, subcategory, icon
       FROM items
       WHERE icon IS NOT NULL AND icon != ''
       ORDER BY category, subcategory, name`,
    )
    for (const row of rows) {
      const key = `${row.category}\t${row.subcategory ?? ''}`
      if (icons[key] == null) icons[key] = row.icon
    }
    return icons
  }

  listItemTypeIcons(): Record<string, string | null> {
    const icons: Record<string, string | null> = {}
    const rows = this.db.all<{
      category: string
      subcategory: string | null
      tier: string | null
      icon: string
    }>(
      `SELECT category, subcategory, tier, icon
       FROM items
       WHERE icon IS NOT NULL AND icon != ''
       ORDER BY category, subcategory, tier, name`,
    )
    for (const row of rows) {
      const key = `${row.category}\t${row.subcategory ?? ''}\t${row.tier ?? ''}`
      if (icons[key] == null) icons[key] = row.icon
    }
    return icons
  }

  getPetMountAcquisitionStats(): {
    rows: number
    specificSource: number
    genericTamingOnly: number
    unknown: number
    petsSpecific: number
    mountsSpecific: number
    petsGeneric: number
    mountsGeneric: number
    mountsUnknown: number
  } {
    const count = (sql: string) => this.db.get<{ n: number }>(sql)?.n ?? 0
    return {
      rows: count('SELECT COUNT(*) AS n FROM pet_mount_acquisition'),
      specificSource: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'specific_source'`,
      ),
      genericTamingOnly: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'generic_taming_only'`,
      ),
      unknown: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'unknown'`,
      ),
      petsSpecific: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'specific_source' AND category = 'pets'`,
      ),
      mountsSpecific: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'specific_source' AND category = 'mounts'`,
      ),
      petsGeneric: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'generic_taming_only' AND category = 'pets'`,
      ),
      mountsGeneric: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'generic_taming_only' AND category = 'mounts'`,
      ),
      mountsUnknown: count(
        `SELECT COUNT(*) AS n FROM pet_mount_acquisition WHERE acquisition_status = 'unknown' AND category = 'mounts'`,
      ),
    }
  }

  listRarities(): string[] {
    return this.db
      .all<{ rarity: string }>(
        `SELECT DISTINCT rarity FROM items
         WHERE rarity IS NOT NULL AND rarity != ''
         ORDER BY rarity`,
      )
      .map((row) => row.rarity)
  }

  listTiers(): string[] {
    return this.db
      .all<{ tier: string }>(
        `SELECT DISTINCT tier FROM items
         WHERE tier IS NOT NULL AND tier != ''
         ORDER BY tier`,
      )
      .map((row) => row.tier)
  }

  listCharacters(): string[] {
    return this.db
      .all<{ character: string }>(
        `SELECT DISTINCT character FROM item_usable_by
         WHERE character IS NOT NULL AND character != ''
         ORDER BY character`,
      )
      .map((row) => row.character)
  }

  listUsableOnEquipment(): string[] {
    return sortAbyssUsableOn(
      this.db
        .all<{ equipment_type: string }>(
          `SELECT DISTINCT equipment_type FROM item_usable_on ORDER BY equipment_type`,
        )
        .map((row) => row.equipment_type),
    )
  }

  listSubcategories(category: string): string[] {
    if (category === 'all') {
      return this.db
        .all<{ subcategory: string }>(
          `SELECT DISTINCT subcategory FROM items
           WHERE subcategory IS NOT NULL AND subcategory != ''
           ORDER BY subcategory`,
        )
        .map((row) => row.subcategory)
    }
    return this.db
      .all<{ subcategory: string }>(
        `SELECT DISTINCT subcategory FROM items
         WHERE category = ? AND subcategory IS NOT NULL AND subcategory != ''
         ORDER BY subcategory`,
        [category],
      )
      .map((row) => row.subcategory)
  }

  listMetricScales(): Record<string, { max: number | null; rule: 'max_refined' | 'max_present' | 'unscalable' }> {
    const scales: Record<string, { max: number | null; rule: 'max_refined' | 'max_present' | 'unscalable' }> = {}
    for (const metric of this.listMetrics()) {
      scales[metric.key] = { max: null, rule: 'unscalable' }
    }
    const rows = this.db.all<{
      metric_key: string
      max_refined: number | null
      max_present: number | null
      refined_count: number
    }>(
      `SELECT
         metric_key,
         MAX(max_value) AS max_refined,
         MAX(base_value) AS max_present,
         SUM(CASE WHEN max_value IS NOT NULL THEN 1 ELSE 0 END) AS refined_count
       FROM item_metrics
       GROUP BY metric_key`,
    )
    for (const row of rows) {
      if (row.refined_count > 0 && row.max_refined != null && row.max_refined > 0) {
        scales[row.metric_key] = { max: row.max_refined, rule: 'max_refined' }
      } else if (row.max_present != null && row.max_present > 0) {
        scales[row.metric_key] = { max: row.max_present, rule: 'max_present' }
      }
    }
    for (const metric of this.listMetrics()) {
      const scale = scales[metric.key]
      if (scale?.max === 99999) {
        const next = this.db.get<{ max: number | null }>(
          `SELECT MAX(max_value) AS max
           FROM item_metrics
           WHERE metric_key = ? AND max_value IS NOT NULL AND max_value <> 99999`,
          [metric.key],
        )
        if (next?.max != null && next.max > 0) {
          scales[metric.key] = { max: next.max, rule: scale.rule }
        }
      }
    }
    return scales
  }

  listCategoryMetricScales(): Record<string, Record<string, { max: number | null; rule: 'max_refined' | 'max_present' | 'unscalable' }>> {
    const scales: Record<string, Record<string, { max: number | null; rule: 'max_refined' | 'max_present' | 'unscalable' }>> = {}
    const rows = this.db.all<{
      category: string
      metric_key: string
      max_refined: number | null
      max_present: number | null
      refined_count: number
    }>(
      `SELECT
         i.category,
         im.metric_key,
         MAX(im.max_value) AS max_refined,
         MAX(im.base_value) AS max_present,
         SUM(CASE WHEN im.max_value IS NOT NULL THEN 1 ELSE 0 END) AS refined_count
       FROM item_metrics im
       JOIN items i ON i.id = im.item_id
       GROUP BY i.category, im.metric_key`,
    )
    for (const row of rows) {
      const categoryScales = scales[row.category] ?? {}
      if (row.refined_count > 0 && row.max_refined != null && row.max_refined > 0) {
        categoryScales[row.metric_key] = { max: row.max_refined, rule: 'max_refined' }
      } else if (row.max_present != null && row.max_present > 0) {
        categoryScales[row.metric_key] = { max: row.max_present, rule: 'max_present' }
      } else {
        categoryScales[row.metric_key] = { max: null, rule: 'unscalable' }
      }
      scales[row.category] = categoryScales
    }
    return scales
  }

  listCategoryMetricCounts(): Record<string, Record<string, number>> {
    const counts: Record<string, Record<string, number>> = {}
    const rows = this.db.all<{
      category: string
      metric_key: string
      item_count: number
    }>(
      `SELECT
         i.category,
         im.metric_key,
         COUNT(*) AS item_count
       FROM item_metrics im
       JOIN items i ON i.id = im.item_id
       WHERE im.base_value IS NOT NULL OR im.max_value IS NOT NULL
       GROUP BY i.category, im.metric_key`,
    )
    for (const row of rows) {
      const bucket = counts[row.category] ?? {}
      bucket[row.metric_key] = row.item_count
      counts[row.category] = bucket
    }
    return counts
  }

  getScrapedPriceQuotes(itemId: string): ScrapedPriceQuote[] {
    const table = this.db.get<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scraped_prices'`,
    )
    if (!table) return []
    const quotes = this.db
      .all<{
        kind: string
        amount_text: string
        amount: number
        currency: string | null
        vendor_name: string | null
      }>(
        `SELECT kind, amount_text, amount, currency, vendor_name
         FROM scraped_prices WHERE item_id = ? AND currency IN ('copper','silver')
         ORDER BY id`,
        [itemId],
      )
      .filter((row) => row.kind === 'vendor' || row.kind === 'buy' || row.kind === 'sell' || row.kind === 'listed')
      .map((row) => ({
        value: Number(row.amount),
        text: row.amount_text,
        label: scrapedPriceLabel(row.kind, row.vendor_name),
        currency: row.currency as 'copper' | 'silver',
        kind: row.kind as ScrapedPriceQuote['kind'],
      }))
    const listed = dedupeListedQuotes(quotes.filter((quote) => quote.kind === 'listed'))
    const rest = quotes.filter((quote) => quote.kind !== 'listed')
    return [...rest, ...listed]
  }

  getSellerReadableShops(): ReadonlyMap<string, string> {
    if (this.sellerReadableShops == null) {
      this.sellerReadableShops = buildSellerReadableShopIndex(this.db)
    }
    return this.sellerReadableShops
  }

  getVendorShopAliases(): ReadonlyMap<string, string> {
    if (this.vendorShopAliases == null) {
      this.vendorShopAliases = buildVendorShopAliasIndex(this.db)
    }
    return this.vendorShopAliases
  }

  listCraftingCatalog(): CraftingCatalogInput {
    const vendorQuotesByItem = new Map<string, VendorPriceQuote[]>()
    const scrapedQuotesByItem = new Map<string, ScrapedPriceQuote[]>()
    const scrapedTable = this.db.get<{ name: string }>(
      `SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'scraped_prices'`,
    )
    if (scrapedTable) {
      const scrapedRows = this.db.all<{
        item_id: string
        kind: string
        amount_text: string
        amount: number
        currency: string | null
        vendor_name: string | null
      }>(
        `SELECT item_id, kind, amount_text, amount, currency, vendor_name
         FROM scraped_prices
         ORDER BY id`,
      )
      for (const row of scrapedRows) {
        if (row.currency !== 'copper' && row.currency !== 'silver') continue
        if (row.kind !== 'vendor' && row.kind !== 'buy' && row.kind !== 'sell' && row.kind !== 'listed') {
          continue
        }
        const list = scrapedQuotesByItem.get(row.item_id) ?? []
        list.push({
          value: Number(row.amount),
          text: row.amount_text,
          label: scrapedPriceLabel(row.kind, row.vendor_name),
          currency: row.currency,
          kind: row.kind,
        })
        scrapedQuotesByItem.set(row.item_id, list)
      }
    }
    const vendorRows = this.db.all<{ item_id: string; lines_json: string | null }>(
      `SELECT item_id, lines_json FROM item_sections WHERE title = 'Sold By'
       UNION ALL
       SELECT item_id, lines_json FROM item_vendors_full`,
    )
    for (const row of vendorRows) {
      const quotes = parseVendorPriceQuotes(parseStoredTokens(row.lines_json))
      const existing = vendorQuotesByItem.get(row.item_id) ?? []
      for (const quote of quotes) {
        if (!existing.some((entry) => entry.value === quote.value && entry.label === quote.label)) {
          existing.push(quote)
        }
      }
      vendorQuotesByItem.set(row.item_id, existing)
    }

    const items = this.db
      .all<{
        id: string
        name: string
        icon: string | null
        buy_price: number | null
        sell_price: number | null
        cannot_sell: number
        silver_base: number | null
        silver_max: number | null
      }>(
        `SELECT i.id, i.name, i.icon, i.buy_price, i.sell_price, i.cannot_sell,
                m.base_value AS silver_base, m.max_value AS silver_max
         FROM items i
         LEFT JOIN item_metrics m ON m.item_id = i.id AND m.metric_key = 'price'`,
      )
      .map((row) => ({
        id: row.id,
        name: row.name,
        icon: row.icon,
        buyPrice: readCopperColumn(row.buy_price),
        sellPrice: readCopperColumn(row.sell_price),
        cannotSell: Boolean(row.cannot_sell),
        silverBase: asNullableNumber(row.silver_base ?? undefined),
        silverMax: asNullableNumber(row.silver_max ?? undefined),
        vendorQuotes: filterRedundantStoredVendorQuotes(
          vendorQuotesByItem.get(row.id) ?? [],
          scrapedQuotesByItem.get(row.id) ?? [],
        ),
        scrapedQuotes: scrapedQuotesByItem.get(row.id) ?? [],
      }))

    const recipes = this.db
      .all<{ item_id: string; title: string; lines_json: string | null }>(
        `SELECT item_id, title, lines_json
         FROM item_sections
         WHERE title IN ('Crafting Recipes', 'Crafting')
         ORDER BY item_id, position`,
      )
      .map((row) => ({
        itemId: row.item_id,
        title: row.title,
        tokens: parseStoredTokens(row.lines_json),
      }))

    const alternatives = this.db
      .all<{
        item_id: string
        quantity: string | null
        group_name: string
        alternatives_json: string
        alternatives_text: string
      }>(
        `SELECT item_id, quantity, group_name, alternatives_json, alternatives_text
         FROM item_crafting_alternatives
         ORDER BY id`,
      )
      .map((row) => ({
        itemId: row.item_id,
        quantity: row.quantity,
        groupName: row.group_name,
        names: parseAlternativeNames(row.alternatives_json, row.alternatives_text),
      }))

    return { items, recipes, alternatives }
  }

  listMetrics(): MetricDefinition[] {
    return this.db
      .all<{
        key: string
        label: string
        unit: string
        metric_group: string
        higher_is_better: number
        item_count: number
      }>(
        `SELECT key, label, unit, metric_group, higher_is_better, item_count
         FROM metrics
         ORDER BY metric_group, label`,
      )
      .map((row) => ({
        key: row.key,
        label: row.label,
        unit: row.unit as MetricUnit,
        group: row.metric_group,
        higherIsBetter: Boolean(row.higher_is_better),
        itemCount: row.item_count,
      }))
  }

  queryFacetSnapshot(query: ItemQuery, searchText = query.search): CatalogFacetSnapshot {
    const compiled = this.compiledSearch(searchText)
    return queryFacetSnapshotAggregated(this.db, query, searchText, compiled.clause)
  }

  queryList(query: ItemQuery, options: { searchText?: string } = {}): ListItem[] {
    const selectedMetric = query.metricKey || ''
    const valueColumn = metricColumn(query.valueSource)
    const searchText = options.searchText ?? query.search
    const compiled = this.compiledSearch(searchText)
    const filter = buildCatalogFilterSql(query, {
      searchText,
      searchClause: compiled.clause,
    })

    if (query.bestInSlot) {
      if (!selectedMetric) {
        return []
      }
    }
    const metricPresentClause = query.bestInSlot ? 'm.metric_key IS NOT NULL' : ''
    const whereParts = [filter.whereSql, metricPresentClause].filter(Boolean)
    const joinType = query.bestInSlot ? 'INNER' : 'LEFT'
    const joinMetric = this.sortMetricKey(query)
    const order = this.buildOrderBy(query, valueColumn, joinMetric)
    const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : ''
    const sql = `
      SELECT
        i.id,
        i.name,
        i.category,
        i.subcategory,
        i.rarity,
        i.tier,
        i.icon,
        i.is_dlc,
        i.is_quest_reward,
        m.base_value AS metric_base,
        m.max_value AS metric_max,
        (
          SELECT GROUP_CONCAT(character, ',')
          FROM (
            SELECT character
            FROM item_usable_by
            WHERE item_id = i.id
            ORDER BY CASE character
              WHEN 'Kliff' THEN 1
              WHEN 'Damiane' THEN 2
              WHEN 'Oongka' THEN 3
              ELSE 4
            END
          )
        ) AS usable_by,
        (
          SELECT GROUP_CONCAT(equipment_type, ',')
          FROM (
            SELECT equipment_type
            FROM item_usable_on
            WHERE item_id = i.id
            ORDER BY equipment_type
          )
        ) AS usable_on,
        p.acquisition_status,
        p.location_text,
        p.acquisition_text,
        p.taming_method
      FROM items i
      LEFT JOIN pet_mount_acquisition p ON p.item_id = i.id
      ${joinType} JOIN item_metrics m
        ON m.item_id = i.id AND m.metric_key = ?
      ${whereClause}
      ${order}
    `

    let rows = this.db.all<ItemRow>(sql, [joinMetric, ...filter.params])
    if (compiled.fuzzyTermsUsed.length > 0 && !query.bestInSlot) {
      const metricsByItem = this.loadMetricsByItem()
      const listItems = rows.map((row) => this.mapListItem(row, metricsByItem))
      return sortItemsByFuzzyRank(listItems, compiled.fuzzyTermsUsed)
    }
    const metricsByItem = this.loadMetricsByItem()
    return rows.map((row) => this.mapListItem(row, metricsByItem))
  }

  private mapListItem(
    row: ItemRow,
    metricsByItem: Map<string, Record<string, MetricValue>>,
  ): ListItem {
    return {
      id: row.id,
      name: row.name,
      category: row.category,
      subcategory: row.subcategory,
      rarity: row.rarity,
      tier: row.tier,
      icon: row.icon,
      usableBy: splitCsv(row.usable_by),
      usableOn: parseListUsableOn(row.category, row.usable_on),
      isDlc: Boolean(row.is_dlc),
      isQuestReward: Boolean(row.is_quest_reward),
      metricBase: asNullableNumber(row.metric_base),
      metricMax: asNullableNumber(row.metric_max),
      metrics: metricsByItem.get(row.id) ?? {},
      categoryLabel: categoryLabel(row.category),
      slotLabel: slotLabel(row),
      itemTypeLabel: itemTypeLabel(row.tier),
      petMountAcquisition: row.acquisition_status
        ? {
            status: row.acquisition_status,
            locationText: row.location_text,
            acquisitionText: row.acquisition_text,
            tamingMethod: row.taming_method,
          }
        : null,
    }
  }

  getItemDetail(itemId: string): ItemRecord | null {
    const item = this.db.get<{
      id: string
      name: string
      category: string
      subcategory: string | null
      rarity: string | null
      tier: string | null
      summary: string | null
      description: string | null
      icon: string | null
      is_dlc: number
      is_quest_reward: number
      abyss_sockets: number | null
      cannot_sell: number
      destroyed_on_break: number
      has_dlc_chip: number
      is_new_in_dlc: number
      buy_price: number | null
      sell_price: number | null
      source_label: string | null
      variant_of: string | null
    }>('SELECT * FROM items WHERE id = ?', [itemId])
    if (!item) return null

    const usableBy = this.db
      .all<{ character: string }>(
        `SELECT character FROM item_usable_by WHERE item_id = ?
         ORDER BY CASE character
           WHEN 'Kliff' THEN 1
           WHEN 'Damiane' THEN 2
           WHEN 'Oongka' THEN 3
           ELSE 4
         END`,
        [itemId],
      )
      .map((row) => row.character)

    const metrics = Object.fromEntries(
      this.db
        .all<{ metric_key: string; base_value: number; max_value: number }>(
          'SELECT metric_key, base_value, max_value FROM item_metrics WHERE item_id = ?',
          [itemId],
        )
        .map((row) => [row.metric_key, { base: row.base_value, max: row.max_value }]),
    )

    const effects = this.db
      .all<{ name: string; category: string | null }>(
        'SELECT name, category FROM item_effects WHERE item_id = ? ORDER BY position',
        [itemId],
      )
      .map((row) => ({ name: row.name, category: row.category ?? '' }))

    const preSlotted = this.db
      .all<{ name: string | null; effect: string | null }>(
        'SELECT name, effect FROM abyss_preslotted WHERE item_id = ? ORDER BY position',
        [itemId],
      )
      .map((row) => ({ name: row.name ?? '', effect: row.effect ?? '' }))

    const usableOnRows = this.db
      .all<{ equipment_type: string }>(
        `SELECT equipment_type FROM item_usable_on WHERE item_id = ? ORDER BY equipment_type`,
        [itemId],
      )
      .map((row) => row.equipment_type)
    const usableOn = parseListUsableOn(
      item.category,
      usableOnRows.length > 0 ? usableOnRows.join(',') : null,
    )

    const refinement = this.db
      .all<{ level: number; price: number | null }>(
        'SELECT level, price FROM refinement_levels WHERE item_id = ? ORDER BY level',
        [itemId],
      )
      .map((level) => {
        const stats = Object.fromEntries(
          this.db
            .all<{ stat_key: string; value: number }>(
              `SELECT stat_key, value FROM refinement_stats
               WHERE item_id = ? AND level = ?`,
              [itemId, level.level],
            )
            .map((row) => [row.stat_key, row.value]),
        )
        const materials = this.db
          .all<{ name: string; quantity: number | null }>(
            `SELECT name, quantity FROM refinement_materials
             WHERE item_id = ? AND level = ?
             ORDER BY position`,
            [itemId, level.level],
          )
          .map((row) => ({ name: row.name, quantity: row.quantity ?? 0 }))
        return {
          level: level.level,
          stats,
          price: level.price,
          materials,
        }
      })

    const acquisition = this.db
      .all<{
        id: number
        type: string
        summary: string | null
        station: string | null
        blueprint: string | null
        vendor_count: number | null
      }>(
        `SELECT id, type, summary, station, blueprint, vendor_count
         FROM acquisitions WHERE item_id = ? ORDER BY position`,
        [itemId],
      )
      .map((row) => this.readAcquisition(row))

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      subcategory: item.subcategory,
      rarity: item.rarity,
      tier: item.tier,
      usableBy,
      summary: item.summary ?? '',
      description: item.description ?? '',
      descriptions: this.readDescriptions(itemId),
      icon: item.icon,
      metrics,
      effects,
      abyssGear:
        item.abyss_sockets == null
          ? null
          : { sockets: item.abyss_sockets, preSlotted },
      usableOn,
      refinement,
      acquisition,
      buyPrice: readCopperColumn(item.buy_price),
      sellPrice: readCopperColumn(item.sell_price),
      sourceLabel: item.source_label,
      variantOf: item.variant_of,
      sections: this.readSections(itemId),
      walkthroughs: this.readWalkthroughs(itemId),
      mapPoints: this.readMapPoints(itemId),
      vendorLines: this.readLineTable('item_vendors_full', itemId),
      questLines: this.readLineTable('item_quest_rewards_full', itemId),
      craftingAlternatives: this.readCraftingAlternatives(itemId),
      refinementAlternatives: this.readRefinementAlternatives(itemId),
      petMountAcquisition: this.readPetMountAcquisition(itemId),
      flags: {
        isDlc: Boolean(item.is_dlc),
        isQuestReward: Boolean(item.is_quest_reward),
        cannotSell: Boolean(item.cannot_sell),
        destroyedOnBreak: Boolean(item.destroyed_on_break),
        hasDlcChip: Boolean(item.has_dlc_chip),
        isNewInDlc: Boolean(item.is_new_in_dlc),
      },
    }
  }

  private readPetMountAcquisition(itemId: string) {
    const row = this.db.get<{
      acquisition_status: string
      location_text: string | null
      acquisition_text: string | null
      taming_method: string | null
    }>(
      `SELECT acquisition_status, location_text, acquisition_text, taming_method
       FROM pet_mount_acquisition
       WHERE item_id = ?`,
      [itemId],
    )
    if (!row) return null
    return {
      status: row.acquisition_status,
      locationText: row.location_text,
      acquisitionText: row.acquisition_text,
      tamingMethod: row.taming_method,
    }
  }

  private readDescriptions(itemId: string) {
    return this.db
      .all<{ collection: string; slug: string; description: string }>(
        `SELECT collection, slug, description
         FROM item_descriptions
         WHERE item_id = ?
         ORDER BY collection, slug`,
        [itemId],
      )
      .map((row) => ({
        collection: row.collection,
        slug: row.slug,
        text: row.description,
      }))
  }

  private readSections(itemId: string) {
    return this.db
      .all<{
        collection: string
        title: string | null
        lines_json: string | null
        tables_json: string | null
        links_json: string | null
      }>(
        `SELECT collection, title, lines_json, tables_json, links_json
         FROM item_sections
         WHERE item_id = ?
         ORDER BY collection, position`,
        [itemId],
      )
      .map((row) => {
        const title = row.title?.trim() ?? ''
        const { links, foodTrustHeaderFavorite } = parseFoodTrustLinksJson(
          row.links_json,
          title,
        )
        return {
          collection: row.collection,
          title,
          lines: uniqueLines([
            ...parseStoredLines(row.lines_json),
            ...parseStoredLines(row.tables_json),
            ...parseStoredLinks(row.links_json),
          ]),
          lineTokens: parseStoredTokens(row.lines_json),
          tables: parseStoredTables(row.tables_json),
          links,
          foodTrustHeaderFavorite,
        }
      })
  }

  private readWalkthroughs(itemId: string) {
    return this.db
      .all<{ section_type: string; text: string }>(
        `SELECT section_type, text
         FROM item_walkthroughs
         WHERE item_id = ?
         ORDER BY id`,
        [itemId],
      )
      .map((row) => ({ sectionType: row.section_type, text: row.text }))
  }

  private readMapPoints(itemId: string) {
    return this.db.all<{ x: number; y: number }>(
      `SELECT x, y FROM item_map_points WHERE item_id = ? ORDER BY position`,
      [itemId],
    )
  }

  private readLineTable(table: 'item_vendors_full' | 'item_quest_rewards_full', itemId: string) {
    const rows = this.db.all<{
      lines_json: string | null
      tables_json: string | null
      links_json: string | null
    }>(`SELECT lines_json, tables_json, links_json FROM ${table} WHERE item_id = ?`, [itemId])
  const vendorLineScore = (candidate: StoredLineToken[]) => {
    let score = candidate.length
    if (candidate.some((token) => /^After\b/i.test(storedTokenText(token)))) score += 200
    if (candidate.some((token) => /^Until\b/i.test(storedTokenText(token)))) score += 100
    if (candidate.some((token) => /^Until you (?:learn|know)\b/i.test(storedTokenText(token)))) score += 150
    if (candidate.some((token) => /^Trust\s+\d+\s+with\b/i.test(storedTokenText(token)))) score += 80
    if (candidate.some((token) => /^Every seller stocks it:/i.test(storedTokenText(token)))) score += 500
    if (candidate.some((token) => /^After\b.+\bUntil\b/i.test(storedTokenText(token)))) score += 120
    return score
  }
  const prosePrefix: string[] = []
  let richest: StoredLineToken[] = []
  let bestScore = -1
  for (const row of rows) {
    const tokens = parseStoredTokens(row.lines_json)
    const candidate =
      tokens.length > 0
        ? tokens
        : uniqueLines([
            ...parseStoredLines(row.lines_json),
            ...parseStoredLines(row.tables_json),
            ...parseStoredLines(row.links_json),
          ])
    for (const token of candidate) {
      const trimmed = storedTokenText(token)
      if (
        /^Every seller stocks it:$/i.test(trimmed) ||
        /^Until your bag is fully expanded$/i.test(trimmed)
      ) {
        if (!prosePrefix.includes(trimmed)) prosePrefix.push(trimmed)
      }
    }
    const score = vendorLineScore(candidate)
    if (score > bestScore) {
      bestScore = score
      richest = candidate
    }
  }
  return [
    ...prosePrefix,
    ...richest.map(storedTokenText).filter((token) => !prosePrefix.includes(token)),
  ]
  }

  private readCraftingAlternatives(itemId: string) {
    return this.db
      .all<{ group_name: string; alternatives_text: string; alternatives_json: string }>(
        `SELECT group_name, alternatives_text, alternatives_json
         FROM item_crafting_alternatives
         WHERE item_id = ?
         ORDER BY id`,
        [itemId],
      )
      .map((row) => ({
        label: row.group_name,
        text: row.alternatives_text,
        names: parseAlternativeNames(row.alternatives_json, row.alternatives_text),
      }))
  }

  private readRefinementAlternatives(itemId: string) {
    return this.db
      .all<{
        level: string | null
        alt_label: string
        material_name: string
        quantity: string | null
      }>(
        `SELECT level, alt_label, material_name, quantity
         FROM item_refinement_alternatives
         WHERE item_id = ?
         ORDER BY id`,
        [itemId],
      )
      .map((row) => ({
        label: [row.level, row.alt_label].filter(Boolean).join(' '),
        text: [row.quantity, row.material_name].filter(Boolean).join(' '),
      }))
  }

  private readAcquisition(row: {
    id: number
    type: string
    summary: string | null
    station: string | null
    blueprint: string | null
    vendor_count: number | null
  }): Acquisition {
    const details = this.db.all<{
      kind: string
      name: string | null
      detail: string | null
      quantity: number | null
      rate: string | null
    }>(
      `SELECT kind, name, detail, quantity, rate
       FROM acquisition_details
       WHERE acquisition_id = ?
       ORDER BY kind, position`,
      [row.id],
    )

    const names = (kind: string) =>
      details
        .filter((detail) => detail.kind === kind && detail.name)
        .map((detail) => detail.name as string)

    return {
      type: row.type,
      summary: row.summary ?? '',
      station: row.station,
      blueprint: row.blueprint,
      vendorCount: row.vendor_count ?? undefined,
      materials: details
        .filter((detail) => detail.kind === 'material' && detail.name)
        .map((detail) => ({
          name: detail.name as string,
          quantity: detail.quantity ?? 0,
        })),
      vendors: names('vendor'),
      enemies: details
        .filter((detail) => detail.kind === 'enemy' && detail.name)
        .map((detail) => ({
          enemy: detail.name as string,
          rate: detail.rate ?? detail.detail ?? '',
        })),
      quests: names('quest'),
      locations: names('location'),
      objects: names('object'),
      containers: names('container'),
      operations: names('operation'),
      npcs: names('npc'),
      characters: names('character'),
      items: names('salvage_item'),
    }
  }

  private sortMetricKey(query: ItemQuery): string {
    if (query.bestInSlot) return query.metricKey
    if (this.isMetricKey(query.sortKey)) return query.sortKey
    return query.metricKey
  }

  private isMetricKey(value: string): boolean {
    if (!this.metricKeys) {
      this.metricKeys = new Set(this.listMetrics().map((metric) => metric.key))
    }
    return this.metricKeys.has(value)
  }

  private loadMetricsByItem(): Map<string, Record<string, MetricValue>> {
    if (this.metricsByItem) return this.metricsByItem
    const grouped = new Map<string, Record<string, MetricValue>>()
    const rows = this.db.all<{
      item_id: string
      metric_key: string
      base_value: number
      max_value: number
    }>('SELECT item_id, metric_key, base_value, max_value FROM item_metrics')
    for (const row of rows) {
      const current = grouped.get(row.item_id) ?? {}
      current[row.metric_key] = { base: row.base_value, max: row.max_value }
      grouped.set(row.item_id, current)
    }
    this.metricsByItem = grouped
    return grouped
  }

  private buildOrderBy(
    query: ItemQuery,
    valueColumn: 'base_value' | 'max_value',
    joinMetric: string,
  ): string {
    const direction = query.bestInSlot || query.sortDirection === 'desc' ? 'DESC' : 'ASC'
    const parts: string[] = []

    if (query.bestInSlot && query.groupBySlot) {
      parts.push(`COALESCE(i.subcategory, i.category) ASC`)
    }

    if (query.bestInSlot || (joinMetric && this.isMetricKey(query.sortKey))) {
      parts.push(`CASE WHEN m.${valueColumn} IS NULL THEN 1 ELSE 0 END ASC`)
      parts.push(`m.${valueColumn} ${query.bestInSlot ? 'DESC' : direction}`)
    } else if (query.sortKey === 'rarity') {
      parts.push(`CASE WHEN i.rarity IS NULL OR i.rarity = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`CASE i.rarity
        WHEN 'Common' THEN 1
        WHEN 'Uncommon' THEN 2
        WHEN 'Rare' THEN 3
        WHEN 'Epic' THEN 4
        WHEN 'Legendary' THEN 5
        ELSE 6
      END ${direction}`)
    } else if (query.sortKey === 'category') {
      parts.push(`i.category ${direction}`)
    } else if (query.sortKey === 'slot') {
      parts.push(`CASE WHEN i.subcategory IS NULL OR i.subcategory = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`i.subcategory ${direction}`)
    } else if (query.sortKey === 'itemType') {
      parts.push(`CASE WHEN i.tier IS NULL OR i.tier = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`i.tier ${direction}`)
    } else if (query.sortKey === 'usableBy') {
      parts.push(`CASE WHEN usable_by IS NULL OR usable_by = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`usable_by ${direction}`)
    } else if (query.sortKey === 'flags') {
      parts.push(`(i.is_dlc * 2 + i.is_quest_reward) ${direction}`)
    } else if (query.sortKey === 'acquisitionStatus') {
      parts.push(`CASE WHEN p.acquisition_status IS NULL OR p.acquisition_status = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`p.acquisition_status ${direction}`)
    } else if (query.sortKey === 'locationText') {
      parts.push(`CASE WHEN p.location_text IS NULL OR p.location_text = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`p.location_text ${direction}`)
    } else if (query.sortKey === 'acquisitionText') {
      parts.push(`CASE WHEN p.acquisition_text IS NULL OR p.acquisition_text = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`p.acquisition_text ${direction}`)
    } else if (query.sortKey === 'tamingMethod') {
      parts.push(`CASE WHEN p.taming_method IS NULL OR p.taming_method = '' THEN 1 ELSE 0 END ASC`)
      parts.push(`p.taming_method ${direction}`)
    } else if (query.sortKey === 'name' || COLUMN_SORT_KEYS.includes(query.sortKey as never)) {
      parts.push(`i.name ${direction}`)
    } else {
      parts.push(`i.name ${direction}`)
    }

    parts.push('i.name ASC')
    return `ORDER BY ${parts.join(', ')}`
  }
}

