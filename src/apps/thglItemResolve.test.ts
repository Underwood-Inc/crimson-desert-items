import { describe, expect, test } from 'vitest'
import {
  descriptionsMatch,
  itemIdFromThglHref,
  resolveItemForThglPage,
  resolveItemIdForVendorStock,
} from '../../scripts/thgl-item-resolve.mjs'

describe('th.gl page to catalog item', () => {
  test('matches honey trade goods description to catalog honey item', () => {
    const byName = new Map([['honey', ['honey-10033']]])
    const itemsById = new Map([
      [
        'honey-10033',
        {
          description:
            'A sticky liquid harvested from beehives, adding strong sweetness to food. It is also used in medicine and preserved food.',
        },
      ],
    ])
    const resolved = resolveItemForThglPage(
      {
        name: 'Honey',
        href: '/db/miscellaneous/item_trade_honey_02',
        descriptionLead:
          'A sticky liquid harvested from beehives, adding strong sweetness to food. It is also used in medicine.',
      },
      byName,
      itemsById,
    )
    expect(resolved.itemId).toBe('honey-10033')
  })

  test('rejects material honey page when descriptions differ from catalog honey', () => {
    const byName = new Map([['honey', ['honey-10033']]])
    const itemsById = new Map([
      [
        'honey-10033',
        {
          description:
            'A sticky liquid harvested from beehives, adding strong sweetness to food. It is also used in medicine and preserved food.',
          category: 'materials',
        },
      ],
    ])
    const resolved = resolveItemForThglPage(
      {
        name: 'Honey',
        href: '/db/materials/item_honey',
        descriptionLead:
          'Made from concentrated sucrose gathered by the bees from flowers. Delivers a rich sweetness with a hint of floral aroma.',
      },
      byName,
      itemsById,
    )
    expect(resolved.itemId).toBeNull()
    expect(resolved.reason).toBe('description_mismatch')
  })

  test('maps vendor-stock item href slug to catalog item id', () => {
    const itemsById = new Map([['inventory-expansion-1', { description: null }]])
    expect(itemIdFromThglHref('/db/miscellaneous/item_inventory_expansion_1', itemsById)).toBe(
      'inventory-expansion-1',
    )
  })

  test('vendor stock lean meat uses href slug despite catalog description mismatch', () => {
    const byName = new Map([
      ['lean meat', ['lean-meat']],
      ['marbled meat', ['marbled-meat']],
    ])
    const itemsById = new Map([
      ['lean-meat', { description: 'Catalog lean meat text that differs from th.gl lead.' }],
    ])
    const ctx = {
      indexByHref: new Map([
        ['/db/materials/item_meat_i', { name: 'Lean Meat', href: '/db/materials/item_meat_i' }],
      ]),
      hrefToItemIdFromPages: new Map(),
      descriptionByHref: new Map([['/db/materials/item_meat_i', 'Wrong lead for lean meat.']]),
      byName,
      itemsById,
    }
    const resolved = resolveItemIdForVendorStock(
      { itemHref: '/db/materials/item_meat_i', itemName: 'Lean Meat' },
      ctx,
    )
    expect(resolved.itemId).toBe('lean-meat')
    expect(resolved.reason).toBe('vendor_stock_href')
  })

  test('description lead prefix match for brimstone material', () => {
    expect(
      descriptionsMatch(
        'A rare mineral highly valued in alchemy alongside mercury. It has long been sought after for its use in gunpowder production.',
        'A rare mineral highly valued in alchemy alongside mercury. It has long been sought after for its use in gunpowder.',
      ),
    ).toBe(true)
  })
})