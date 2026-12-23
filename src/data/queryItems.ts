import type { ItemQuery, ListItem, ListRow } from './types.ts'

export const DEFAULT_QUERY: ItemQuery = {
  search: '',
  category: 'all',
  subcategory: 'all',
  rarity: 'all',
  character: 'all',
  dlc: 'all',
  quest: 'all',
  metricKey: '',
  valueSource: 'max',
  sortKey: 'name',
  sortDirection: 'asc',
  bestInSlot: false,
  groupBySlot: true,
}

export function buildListRows(items: ListItem[], query: ItemQuery): ListRow[] {
  if (!(query.bestInSlot && query.groupBySlot)) {
    return items.map((item, index) => ({
      kind: 'item',
      id: item.id,
      item,
      rank: query.bestInSlot ? index + 1 : null,
    }))
  }

  const rows: ListRow[] = []
  let currentSlot = ''
  let slotCount = 0
  let slotStart = 0

  const flushCount = (start: number, count: number) => {
    const header = rows[start]
    if (header && header.kind === 'group') {
      header.count = count
    }
  }

  for (const item of items) {
    if (item.slotLabel !== currentSlot) {
      if (currentSlot) {
        flushCount(slotStart, slotCount)
      }
      currentSlot = item.slotLabel
      slotCount = 0
      slotStart = rows.length
      rows.push({
        kind: 'group',
        id: `group-${currentSlot}`,
        label: currentSlot,
        count: 0,
      })
    }
    slotCount += 1
    rows.push({
      kind: 'item',
      id: item.id,
      item,
      rank: slotCount,
    })
  }

  if (currentSlot) {
    flushCount(slotStart, slotCount)
  }

  return rows
}
