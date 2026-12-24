import { describe, expect, test } from 'vitest'
import type { MaterialCostLine } from '../molecules/catalog/craftingCost.ts'
import { materialSellMatchesListed } from '../molecules/catalog/materialQuotePresentation.ts'

function line(partial: Partial<MaterialCostLine>): MaterialCostLine {
  return {
    name: 'Abyss Cell',
    quantityText: '×1',
    lineCost: null,
    basis: null,
    sellCopper: null,
    sellUnit: null,
    sellPriceText: null,
    copperVendorUnit: null,
    copperVendorQuotes: [],
    listedQuotes: [],
    vendorQuotes: [],
    silverBase: null,
    silverMax: null,
    craftable: false,
    craftUnit: null,
    nested: null,
    ...partial,
  }
}

describe('materialSellMatchesListed', () => {
  test('true when sell and listed copper match and no vendor buy', () => {
    expect(
      materialSellMatchesListed(
        line({
          sellCopper: 1000,
          listedQuotes: [
            {
              value: 1000,
              text: '1000',
              label: 'th.gl listed price',
              currency: 'copper',
              kind: 'listed',
            },
          ],
        }),
      ),
    ).toBe(true)
  })

  test('false when a vendor buy price exists', () => {
    expect(
      materialSellMatchesListed(
        line({
          sellCopper: 1000,
          copperVendorUnit: 500,
          listedQuotes: [
            {
              value: 1000,
              text: '1000',
              label: 'th.gl listed price',
              currency: 'copper',
              kind: 'listed',
            },
          ],
        }),
      ),
    ).toBe(false)
  })
})