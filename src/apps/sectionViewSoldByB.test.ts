import { describe, expect, test } from 'vitest'
import {
  catalog,
  detail,
  section,
  priceContextFor,
  soldByPresented,
  tokenVisible,
  tokenVisibleInPresentation,
  shownText,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view sold by b', () => {
  test('supply contract Sold By keeps combined trust and Until requirement in shown text', () => {
    const presented = soldByPresented('food-supply-contract-kharonso')
    const shown = shownText(presented)
    const token =
      'Trust 2 with Grania · Until you have Food Supply Contract - Kharonso'
    expect(tokenVisible(token, shown, 'Sold By')).toBe(true)
    expect(shown).toContain(token)
  })

  test('Bread Sold By avoids Street-at-Vendor catalog parse row', () => {
    const presented = soldByPresented('bread')
    const text = shownText(presented)
    expect(text).not.toMatch(/Street at Vendor/i)
    expect(
      presented.entries.filter(
        (entry) => entry.kind === 'vendor' && entry.seller === 'Street',
      ),
    ).toHaveLength(0)
    expect(text).not.toMatch(/BlackMarket/i)
  })

  test('Apple Sold By maps farm owners and drops owner shorthand prose', () => {
    const presented = soldByPresented('apple')
    const prose = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(prose.some((line) => /^Her \d+ Owner$/i.test(line))).toBe(false)
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Glenbright Farm Owner')).toBe(
      true,
    )
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Bradenfern Farm Owner')).toBe(true)
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Pollengarth Apiary Owner')).toBe(
      true,
    )
    expect(vendors.some((entry) => entry.kind === 'vendor' && entry.seller === 'Butcher')).toBe(false)
  })

  test('Grey Wolf Leather Armor Sold By uses readable tailor shops with requirements separate from names', () => {
    const presented = soldByPresented('grey-wolf-leather-armor')
    const text = shownText(presented)
    expect(text).not.toMatch(/6\.96 Dalt/i)
    expect(text).not.toMatch(/Pai Costume/i)
    expect(text).not.toMatch(/Greymane Barber/i)
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Lola' && /Pailune Tailor/i.test(e.shop))).toBe(
      true,
    )
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Dalt' && /Hernand Barber/i.test(e.shop))).toBe(
      true,
    )
    expect(
      vendors.some(
        (e) =>
          e.kind === 'vendor' &&
          /Greymane Castle Tailor/i.test(e.shop) &&
          e.prices?.some((p) => p.label === 'Buy from vendor'),
      ),
    ).toBe(true)
    const lola = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Lola')
    expect(lola?.requirement).toMatch(/Trust 2 with Lola/i)
    const dalt = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Dalt')
    expect(dalt?.requirement).toMatch(/Expanding the Camp/i)
  })

  test('Engraved Copper Earring Sold By has no detached Camp Craftsman prose above sell price', () => {
    const presented = soldByPresented('engraved-copper-earring')
    const lines = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(lines).not.toContain('Camp Craftsman')
    expect(lines).not.toContain('Camp Accessory')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && e.seller === 'Connor' && /Camp Craftsman/i.test(e.shop))).toBe(
      true,
    )
  })

  test('Arrow Sold By includes Saltroad Camp Smuggler at scraped copper', () => {
    const presented = soldByPresented('arrow')
    const vendors = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(vendors.some((e) => e.kind === 'vendor' && /Saltroad Camp Smuggler/i.test(e.shop))).toBe(true)
    expect(vendors.some((e) => e.kind === 'vendor' && e.shop === 'Smuggler')).toBe(false)
  })

  test('Bread Sold By expands tavern shorts and drops Housing Grocery prose', () => {
    const presented = soldByPresented('bread')
    expect(presented.entries.some((e) => e.kind === 'line' && e.text === 'Housing Grocery')).toBe(false)
    const vendors = presented.entries.filter((e) => e.kind === 'vendor')
    expect(
      vendors.some((e) => e.kind === 'vendor' && e.seller === 'Anne' && e.shop === 'Del Tavern'),
    ).toBe(true)
    expect(
      vendors.some((e) => e.kind === 'vendor' && e.seller === 'Ava' && e.shop === 'Pai Tavern'),
    ).toBe(true)
    expect(
      vendors.filter(
        (e) => e.kind === 'vendor' && e.seller === 'Anne' && e.shop === 'Del Tavern',
      ),
    ).toHaveLength(1)
    expect(
      vendors.some((e) => e.kind === 'vendor' && !e.seller?.trim() && e.shop === 'Del Tavern'),
    ).toBe(false)
    expect(
      vendors.some((e) => e.kind === 'vendor' && !e.seller?.trim() && e.shop === 'Pai Tavern'),
    ).toBe(false)
  })

  test('Tariv Cloth Cloak Sold By uses Tariv Tailor shop and separates Once you know requirement', () => {
    const presented = soldByPresented('tariv-cloth-cloak')
    expect(
      presented.entries.some((e) => e.kind === 'line' && /Once you know Elise/i.test(e.text)),
    ).toBe(false)
    const vendors = presented.entries.filter((e) => e.kind === 'vendor')
    const elise = vendors.filter((e) => e.kind === 'vendor' && e.seller === 'Elise')
    expect(elise).toHaveLength(1)
    expect(elise[0]?.shop).toMatch(/Tariv Tailor's Shop/i)
    expect(elise[0]?.prices?.some((p) => p.label === 'Buy from vendor')).toBe(true)
    const dalt = vendors.find((e) => e.kind === 'vendor' && e.seller === 'Dalt')
    expect(dalt?.shop).toBe('Hernand Barber Shop')
    expect(dalt?.requirement).toMatch(/Once you know Elise/i)
  })

  test('Jester Leather Coat Sold By uses wildlife park tailor once for Marielle', () => {
    const presented = soldByPresented('jester-leather-coat')
    const marielle = presented.entries.filter(
      (e) => e.kind === 'vendor' && e.seller === 'Marielle' && /Wildlife Park Tailor/i.test(e.shop ?? ''),
    )
    expect(marielle).toHaveLength(1)
    expect(marielle[0]?.requirement).toMatch(/Trust 2 with Marielle/i)
  })
})
