import { describe, expect, test } from 'vitest'
import { DEFAULT_QUERY } from '../molecules/catalog/queryItems.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { presentSection, presentTokenList } from '../molecules/catalog/sectionView.ts'
import { isRefinementStatsSection } from '../molecules/catalog/statsView.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

function detail(id: string) {
  const item = catalog.getItemDetail(id)
  if (!item) throw new Error(`missing ${id}`)
  return item
}

function section(id: string, title: string) {
  const found = detail(id).sections.find((entry) => entry.title === title)
  if (!found) throw new Error(`missing ${title} on ${id}`)
  return found
}

function shownText(presented: { chips: Array<{ label: string; value: string; stored: string }>; storedLines: string[] }) {
  return [
    ...presented.chips.flatMap((chip) => [chip.label, chip.value, chip.stored]),
    ...presented.storedLines,
  ].join(' ')
}

describe('section view', () => {
  test('presents Acria Sword Item Stats as separate labeled chips', () => {
    const presented = presentSection(section('acria-sword', 'Item Stats'))
    expect(presented.chips).toEqual(
      expect.arrayContaining([
        { label: 'Weapons', value: '', stored: 'Weapons' },
        { label: 'One-Handed Weapons', value: '', stored: 'One-Handed Weapons' },
        { label: 'Sword', value: '', stored: 'Sword' },
        { label: 'Legendary', value: '', stored: 'Legendary' },
        { label: 'Usable by:', value: 'Kliff, Oongka', stored: 'Usable by: Kliff, Oongka' },
        { label: 'Attack', value: '10 → 30', stored: 'Attack 10 → 30' },
        { label: 'Critical Rate', value: 'Lv 1 → Lv 2', stored: 'Critical Rate Lv 1 → Lv 2' },
        { label: 'Destruction I', value: '', stored: 'Destruction I' },
        { label: 'Insight I', value: '', stored: 'Insight I' },
        { label: 'Locked', value: '', stored: 'Locked' },
        { label: 'Source', value: 'Loot', stored: 'Source Loot' },
        { label: 'Buy', value: '1,170.00', stored: 'Buy 1,170.00' },
        { label: 'Sell', value: '4.45', stored: 'Sell 4.45' },
      ]),
    )
    expect(presented.storedLines).toEqual(
      expect.arrayContaining([
        'A reliable source / location for this item.',
        'A mysterious curved sword imbued with a radiant golden glow. Much like the history of the Crimson Desert, shrouded in mystery to outsiders, this weapon is equally enigmatic. Its ornate patterns and bizarre embellishments suggest the blade was forged for ritualistic purposes.',
      ]),
    )
    expect(shownText(presented)).not.toContain('Weapons One-Handed Weapons Sword Legendary')
  })

  test('keeps recoverable vendor, shop, and price apart and hides the mashed link', () => {
    const presented = presentSection(section('acria-sword', 'Recoverable Items'))
    expect(presented.storedLines).toContain(
      'Shops list it here only after you have found it yourself, so you can buy it back if you lose it.',
    )
    expect(presented.chips.map((chip) => ({ label: chip.label, value: chip.value }))).toEqual([
      { label: 'Gurbit', value: '' },
      { label: 'Equipment Shop', value: '11.7' },
    ])
    expect(shownText(presented)).not.toContain('GurbitEquipment Shop11.7')
  })

  test('attaches bare vendor prices to the preceding shop chip', () => {
    const presented = presentTokenList(
      ['Patrigio', "Patrigio's Secret Shop", '1.20'],
      'Vendors',
    )
    expect(presented.chips.map((chip) => ({ label: chip.label, value: chip.value }))).toEqual([
      { label: 'Patrigio', value: '' },
      { label: "Patrigio's Secret Shop", value: '1.20' },
    ])
  })

  test('keeps Sold By vendor and shop names as separate stored chips', () => {
    const presented = presentSection(section('acria-sword', 'Sold By'))
    expect(presented.chips).toEqual([
      { label: 'Gurbit', value: '', stored: 'Gurbit' },
      { label: 'Crimson Mountains Equipment', value: '', stored: 'Crimson Mountains Equipment' },
    ])
    const vendors = presentTokenList(detail('acria-sword').vendorLines)
    expect(vendors.chips.map((chip) => chip.label)).toEqual(['Gurbit', 'Crimson Mountains Equipment'])
  })

  test('splits stored Sold By condition lists on the stored separator', () => {
    const sections = detail('battered-vegetables').sections.filter((entry) => entry.title === 'Sold By')
    const presented = sections.map((entry) => presentSection(entry))
    const shown = presented.map((entry) => shownText(entry)).join(' ')
    expect(shown).toContain('After Resounding Victory (The End of Greed)')
    expect(shown).toContain('Until Dance with the Devil (The Face Behind the Mask)')
    expect(shown).toContain('Southern Street Vendor')
    expect(shown).not.toContain('After Resounding Victory (The End of Greed) · Until Dance with the Devil')
  })

  test('keeps How to Obtain steps in stored order', () => {
    const presented = presentSection(section('acria-sword', 'How to Obtain'))
    const order = presented.entries.map((entry) => (entry.kind === 'chip' ? entry.chip.stored : entry.text))
    expect(order[0]).toBe('This involves solving an interesting multi-step puzzle.')
    expect(order.indexOf('1. Enter Stellen Manor')).toBeLessThan(order.indexOf('How to get a Second Copy'))
    expect(order.indexOf('1 → 3 → 4 → 2 → 1 → 3 → 4.')).toBeLessThan(order.indexOf('3. Pick up the Secret Book'))
  })

  test('splits Acria Sword crafting alternatives into separate stored chips', () => {
    const presented = presentSection(section('acria-sword', 'Crafting Recipes'))
    expect(presented.chips.map((chip) => chip.label)).toEqual(
      expect.arrayContaining([
        'Power Core - Gate of Collapse',
        'Power Core - Ore of Resipiscence',
        'Power Core - Casket of Illusions',
        'Power Core - Crown of Shadows',
        'Power Core - Spire of Defiance',
      ]),
    )
    expect(shownText(presented)).not.toContain(
      'Power Core - Gate of Collapse, Power Core - Ore of Resipiscence',
    )
  })

  test('keeps each Acria Sword socket together as one chip', () => {
    const sockets = presentSection(section('acria-sword', 'Sockets (2)'))
    expect(sockets.chips.map((chip) => chip.stored)).toEqual([
      'Destruction I — 1 Attack',
      'Insight I — Lv 1 Critical Rate',
    ])
    expect(shownText(sockets)).not.toContain('Destruction I1 Attack')
    const socketStats = presentSection(section('acria-sword', 'Socket Stats'))
    expect(socketStats.chips).toEqual([
      { label: 'Attack', value: '+1', stored: 'Attack +1' },
      { label: 'Critical Rate', value: 'Lv.1', stored: 'Critical Rate Lv.1' },
    ])
  })

  test('groups every counted socket section into one chip per socket', { timeout: 30000 }, () => {
    const mismatches: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const entry of item.sections) {
        const match = entry.title.trim().match(/^Sockets \((\d+)\)$/)
        if (!match) continue
        const presented = presentSection(entry)
        const expected = Number(match[1])
        if (presented.chips.length !== expected) {
          mismatches.push(`${item.id} ${entry.title}: ${presented.chips.map((chip) => chip.stored).join(' | ')}`)
        }
        const shown = shownText(presented)
        for (const token of entry.lineTokens) {
          if (token.trim() && !shown.includes(token.trim())) {
            mismatches.push(`${item.id} dropped ${token}`)
          }
        }
      }
    }
    expect(mismatches).toEqual([])
  })

  test('pairs Rebuy from Merchant labels with their stored values', () => {
    const presented = presentSection(section('acria-sword', 'Rebuy from Merchant'))
    expect(presented.chips).toEqual(
      expect.arrayContaining([
        { label: 'Store', value: 'Crimson Mountains Fortress Quartermaster', stored: 'Store Crimson Mountains Fortress Quartermaster' },
        { label: 'Location', value: 'Crimson Desert', stored: 'Location Crimson Desert' },
        { label: 'Stock', value: '1', stored: 'Stock 1' },
        { label: 'Price', value: '1170.00', stored: 'Price 1170.00' },
      ]),
    )
    expect(presented.storedLines).toContain('Found in the world. Rebuy here if sold or lost')
  })

  test('keeps every stored section token visible and reports unsplittable lines', { timeout: 30000 }, () => {
    const missing: string[] = []
    const unsplittable: string[] = []
    const runOn: string[] = []
    for (const row of catalog.queryList(DEFAULT_QUERY)) {
      const item = catalog.getItemDetail(row.id)
      if (!item) continue
      for (const entry of item.sections) {
        if (/^refinement\b/i.test(entry.title.trim()) || isRefinementStatsSection(entry)) continue
        if (entry.lineTokens.length === 0 && entry.lines.length === 0) continue
        const presented = presentSection(entry)
        const shown = shownText(presented)
        for (const token of entry.lineTokens) {
          const text = token.trim()
          if (!text || text === ',') continue
          const commaParts = text.split(',').map((part) => part.trim()).filter(Boolean)
          const separatorParts = text.includes(' · ') ? text.split(' · ').map((part) => part.trim()).filter(Boolean) : []
          const visible =
            shown.includes(text) ||
            (separatorParts.length > 1 && separatorParts.every((part) => shown.includes(part))) ||
            (commaParts.length > 1 && commaParts.every((part) => shown.includes(part)))
          if (!visible) missing.push(`${item.id} / ${entry.title}: ${text}`)
        }
        for (const line of presented.unsplittable) unsplittable.push(`${item.id} / ${entry.title}: ${line}`)
        if (entry.lineTokens.length > 2 && presented.chips.length === 0 && presented.storedLines.length === 1) {
          const joined = entry.lineTokens.join(' ')
          if (presented.storedLines[0] === joined && !presented.storedLines[0]?.includes('.')) {
            runOn.push(`${item.id} / ${entry.title}: ${joined}`)
          }
        }
      }
      const vendorShown = shownText(presentTokenList(item.vendorLines))
      for (const token of item.vendorLines) {
        const text = token.trim()
        const parts = text.includes(' · ') ? text.split(' · ').map((part) => part.trim()).filter(Boolean) : [text]
        if (text && !parts.every((part) => vendorShown.includes(part))) missing.push(`${item.id} / Vendors: ${token}`)
      }
      const questShown = shownText(presentTokenList(item.questLines))
      for (const token of item.questLines) {
        if (token.trim() && !questShown.includes(token.trim())) missing.push(`${item.id} / Quest rewards: ${token}`)
      }
    }
    expect(missing).toEqual([])
    expect(unsplittable).toEqual([])
    expect(runOn).toEqual([])
  })
})
