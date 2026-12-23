import { categoryLabel, slotLabel } from '../data/format.ts'
import type {
  Acquisition,
  ItemQuery,
  ItemRecord,
  ListItem,
  MetricDefinition,
  MetricUnit,
} from '../data/types.ts'
import { buildSearchClause } from './searchSql.ts'
import type { SqlClient, SqlValue } from './sqlClient.ts'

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
}

function asNullableNumber(value: SqlValue | undefined): number | null {
  if (value == null) return null
  return typeof value === 'number' ? value : Number(value)
}

function splitCsv(value: string | null): string[] {
  if (!value) return []
  return value.split(',').map((part) => part.trim()).filter(Boolean)
}

function metricColumn(source: ItemQuery['valueSource']): 'base_value' | 'max_value' {
  return source === 'base' ? 'base_value' : 'max_value'
}

export class ItemCatalog {
  private readonly db: SqlClient

  constructor(db: SqlClient) {
    this.db = db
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

  listCategories(): string[] {
    return this.db
      .all<{ key: string }>('SELECT key FROM categories ORDER BY key')
      .map((row) => row.key)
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

  queryList(query: ItemQuery): ListItem[] {
    const where: string[] = []
    const params: SqlValue[] = []
    const selectedMetric = query.metricKey || ''
    const valueColumn = metricColumn(query.valueSource)

    if (query.category !== 'all') {
      where.push('i.category = ?')
      params.push(query.category)
    }
    if (query.subcategory !== 'all') {
      where.push('i.subcategory = ?')
      params.push(query.subcategory)
    }
    if (query.rarity === 'unrated') {
      where.push('i.rarity IS NULL')
    } else if (query.rarity !== 'all') {
      where.push('i.rarity = ?')
      params.push(query.rarity)
    }
    if (query.character === 'unrestricted') {
      where.push('NOT EXISTS (SELECT 1 FROM item_usable_by u WHERE u.item_id = i.id)')
    } else if (query.character !== 'all') {
      where.push(`(
        NOT EXISTS (SELECT 1 FROM item_usable_by u WHERE u.item_id = i.id)
        OR EXISTS (
          SELECT 1 FROM item_usable_by u
          WHERE u.item_id = i.id AND u.character = ?
        )
      )`)
      params.push(query.character)
    }
    if (query.dlc === 'dlc') where.push('i.is_dlc = 1')
    if (query.dlc === 'base') where.push('i.is_dlc = 0')
    if (query.quest === 'quest') where.push('i.is_quest_reward = 1')
    if (query.quest === 'other') where.push('i.is_quest_reward = 0')

    const search = buildSearchClause(query.search)
    if (search) {
      where.push(search.sql)
      params.push(...search.params)
    }

    if (query.bestInSlot) {
      if (!selectedMetric) {
        return []
      }
      where.push('m.metric_key IS NOT NULL')
    }

    const joinType = query.bestInSlot ? 'INNER' : 'LEFT'
    const order = this.buildOrderBy(query, valueColumn)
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
        ) AS usable_by
      FROM items i
      ${joinType} JOIN item_metrics m
        ON m.item_id = i.id AND m.metric_key = ?
      ${where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''}
      ${order}
    `

    const rows = this.db.all<ItemRow>(sql, [selectedMetric, ...params])
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category,
      subcategory: row.subcategory,
      rarity: row.rarity,
      tier: row.tier,
      icon: row.icon,
      usableBy: splitCsv(row.usable_by),
      isDlc: Boolean(row.is_dlc),
      isQuestReward: Boolean(row.is_quest_reward),
      metricBase: asNullableNumber(row.metric_base),
      metricMax: asNullableNumber(row.metric_max),
      categoryLabel: categoryLabel(row.category),
      slotLabel: slotLabel(row),
    }))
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
      icon: string | null
      is_dlc: number
      is_quest_reward: number
      abyss_sockets: number | null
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
      icon: item.icon,
      metrics,
      effects,
      abyssGear:
        item.abyss_sockets == null
          ? null
          : { sockets: item.abyss_sockets, preSlotted },
      refinement,
      acquisition,
      flags: {
        isDlc: Boolean(item.is_dlc),
        isQuestReward: Boolean(item.is_quest_reward),
      },
    }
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

  private buildOrderBy(query: ItemQuery, valueColumn: 'base_value' | 'max_value'): string {
    const direction = query.bestInSlot || query.sortDirection === 'desc' ? 'DESC' : 'ASC'
    const metricSort = query.bestInSlot || (query.sortKey !== 'name' && Boolean(query.metricKey))
    const parts: string[] = []

    if (query.bestInSlot && query.groupBySlot) {
      parts.push(`COALESCE(i.subcategory, i.category) ASC`)
    }
    if (metricSort) {
      parts.push(`CASE WHEN m.${valueColumn} IS NULL THEN 1 ELSE 0 END ASC`)
      parts.push(`m.${valueColumn} ${query.bestInSlot ? 'DESC' : direction}`)
    } else {
      parts.push(`i.name ${direction}`)
    }
    parts.push('i.name ASC')
    return `ORDER BY ${parts.join(', ')}`
  }
}

