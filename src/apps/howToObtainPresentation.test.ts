import { describe, expect, test } from 'vitest'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function section(itemId: string, title: string) {
  const item = catalog.getItemDetail(itemId)
  const entry = item?.sections.find((row) => row.title.trim() === title)
  if (!entry) throw new Error(`missing ${itemId} ${title}`)
  return entry
}

describe('How to Obtain presentation', () => {
  test('quest Qty is plain text without price chips', () => {
    for (const itemId of ['crossroads-necklace', 'awakened-spirit']) {
      const presented = presentSection(section(itemId, 'How to Obtain'))
      expect(presented.chips.some((chip) => chip.label === 'Price')).toBe(false)
      const qty = presented.chips.find((chip) => chip.label === 'Qty')
      expect(qty).toMatchObject({ value: '1', valueKind: 'text' })
    }
  })

  test('Architect Leather Gloves vendor Stock is not a price', () => {
    const presented = presentSection(section('architects-leather-gloves', 'How to Obtain'))
    expect(presented.chips.filter((chip) => chip.label === 'Price')).toHaveLength(1)
    const stock = presented.chips.find((chip) => chip.label === 'Stock')
    expect(stock?.valueKind).toBe('text')
    const price = presented.chips.find((chip) => chip.label === 'Price')
    expect(price?.valueCopper).toBe(900)
    expect(presented.chips.filter((chip) => chip.label === 'Price')).toHaveLength(1)
    const shown = presented.chips.map((chip) => chip.stored).join(' ')
    expect(shown.match(/Price/g)?.length).toBe(1)
  })
})