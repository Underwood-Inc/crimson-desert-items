import { describe, expect, test } from 'vitest'
import {
  catalog,
  DEFAULT_QUERY,
  detail,
  section,
  priceContextFor,
  presentSection,
  presentTokenList,
  knownSellCopperFromQuotes,
  locationSectionHasContent,
  isRefinementStatsSection,
  soldByPresented,
  tokenVisible,
  tokenVisibleInPresentation,
  shownText,
  mergeItemSections,
  isBarePrice,
} from '../molecules/catalog/sectionViewTestHarness.ts'

describe('section view presentation b', () => {
  test('Ancient Shield recoverable lists sell price after explanation prose', () => {
    const item = detail('ancient-shield')
    const quotes = catalog.getScrapedPriceQuotes('ancient-shield')
    const presented = presentSection(section('ancient-shield', 'Recoverable Items'), {
      recoverable: {
        silverPriceBase: item.metrics.price?.base ?? null,
        vendorQuotes: quotes,
        knownSellCopper: knownSellCopperFromQuotes(quotes, item.sellPrice),
      },
    })
    const kinds = presented.entries.map((entry) => entry.kind)
    const proseIndex = kinds.indexOf('line')
    const sellIndex = presented.entries.findIndex(
      (entry) =>
        entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price'),
    )
    const shopIndex = presented.entries.findIndex(
      (entry) => entry.kind === 'vendor' && entry.seller === 'Leore',
    )
    expect(proseIndex).toBeGreaterThanOrEqual(0)
    expect(shopIndex).toBeGreaterThan(proseIndex)
    const shopRow = presented.entries[shopIndex]
    expect(knownSellCopperFromQuotes(quotes, item.sellPrice)).toBe(574)
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price' && p.copper === 1510),
      ),
    ).toBe(false)
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.prices?.some((p) => p.label === 'Buyback price' && p.copper === 151_000),
      ),
    ).toBe(true)
  })

  test('presents Sold By as seller at shop rows', () => {
    const priceContext = priceContextFor('acria-sword')
    const presented = presentSection(section('acria-sword', 'Sold By'), priceContext)
    const vendorEntries = presented.entries.filter((entry) => entry.kind === 'vendor')
    expect(
      presented.entries.some(
        (entry) =>
          entry.kind === 'vendor' && entry.prices?.some((p) => p.label === 'Sell price'),
      ),
    ).toBe(true)
    expect(
      vendorEntries.some(
        (entry) =>
          entry.seller === 'Gurbit' && entry.shop === 'Crimson Mountains Equipment Shop',
      ),
    ).toBe(true)
    const vendors = presentTokenList(detail('acria-sword').vendorLines, 'Vendors', priceContext)
    expect(
      vendors.entries.some(
        (entry) =>
          entry.kind === 'vendor' &&
          entry.seller === 'Gurbit' &&
          entry.shop === 'Crimson Mountains Equipment Shop',
      ),
    ).toBe(true)
  })

  test('splits stored Sold By condition lists on the stored separator', () => {
    const scrapedQuotes = catalog.getScrapedPriceQuotes('battered-vegetables')
    const knownSellCopper = knownSellCopperFromQuotes(
      scrapedQuotes,
      detail('battered-vegetables').sellPrice,
    )
    const priceContext = { scrapedQuotes, knownSellCopper }
    const merged = mergeItemSections(detail('battered-vegetables').sections).find(
      (entry) => entry.title === 'Sold By',
    )
    if (!merged) throw new Error('no merged Sold By')
    const presented = presentSection(merged, {
      ...priceContext,
      sellerReadableShops: catalog.getSellerReadableShops(),
      vendorShopAliases: catalog.getVendorShopAliases(),
    })
    const shown = shownText(presented)
    expect(shown).toContain('After Resounding Victory (The End of Greed)')
    expect(shown).toContain('Until Dance with the Devil (The Face Behind the Mask)')
    expect(shown).toContain('Southern Street Vendor')
    const southern = presented.entries.find(
      (e) => e.kind === 'vendor' && /Southern Street Vendor #2/i.test(e.shop ?? ''),
    )
    expect(southern?.requirement).toMatch(/Resounding Victory/)
    expect(southern?.requirement).toMatch(/Dance with the Devil/)
  })

  test('keeps How to Obtain steps in stored order', () => {
    const presented = presentSection(section('acria-sword', 'How to Obtain'))
    const order = presented.entries.map((entry) => (entry.kind === 'chip' ? entry.chip.stored : entry.text))
    expect(order[0]).toBe('This involves solving an interesting multi-step puzzle.')
    expect(order.indexOf('1. Enter Stellen Manor')).toBeLessThan(order.indexOf('How to get a Second Copy'))
    expect(order.indexOf('1 → 3 → 4 → 2 → 1 → 3 → 4.')).toBeLessThan(order.indexOf('3. Pick up the Secret Book'))
  })

  test('presents Acria Sword crafting as recipe lines with any-groups', () => {
    const presented = presentSection(section('acria-sword', 'Crafting Recipes'))
    const lines = presented.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)
    expect(lines.some((line) => line.startsWith('Crafted at'))).toBe(true)
    const recipe = presented.entries.find((entry) => entry.kind === 'craftRecipe')
    expect(recipe?.kind).toBe('craftRecipe')
    expect(shownText(presented)).toContain('Power Core - Gate of Collapse')
    expect(shownText(presented)).toContain('Power Core - Spire of Defiance')
  })

  test('keeps each Acria Sword socket together as one line', () => {
    const sockets = presentSection(section('acria-sword', 'Sockets (2)'))
    expect(sockets.entries.filter((entry) => entry.kind === 'line').map((entry) => entry.text)).toEqual([
      'Destruction I — 1 Attack',
      'Insight I — Lv 1 Critical Rate',
    ])
    expect(shownText(sockets)).not.toContain('Destruction I1 Attack')
    const socketStats = presentSection(section('acria-sword', 'Socket Stats'))
    expect(socketStats.entries.filter((entry) => entry.kind === 'line')).toEqual([
      { kind: 'line', text: 'Attack: +1' },
      { kind: 'line', text: 'Critical Rate: Lv.1' },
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
        const lineCount = presented.entries.filter((row) => row.kind === 'line').length
        if (lineCount !== expected) {
          mismatches.push(`${item.id} ${entry.title}: ${presented.entries.map((row) => (row.kind === 'line' ? row.text : '')).join(' | ')}`)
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
        expect.objectContaining({
          label: 'Store',
          value: 'Crimson Mountains Fortress Quartermaster',
          stored: 'Store Crimson Mountains Fortress Quartermaster',
        }),
        expect.objectContaining({
          label: 'Location',
          value: 'Crimson Desert',
          stored: 'Location Crimson Desert',
        }),
        expect.objectContaining({ label: 'Stock', value: '1', stored: 'Stock 1' }),
        expect.objectContaining({
          label: 'Price',
          value: '1170',
          valueCopper: 117000,
          stored: 'Price 1170',
          valueKind: 'price',
        }),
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
      const priceContext = priceContextFor(row.id)
      for (const entry of mergeItemSections(item.sections)) {
        if (/^refinement\b/i.test(entry.title.trim()) || isRefinementStatsSection(entry)) continue
        if (entry.lineTokens.length === 0 && entry.lines.length === 0) continue
        const title = entry.title.trim()
        const presented = presentSection(entry, {
          ...priceContext,
          ...(title === 'Recoverable Items'
            ? {
                recoverable: {
                  silverPriceBase: item.metrics.price?.base ?? null,
                  vendorQuotes: priceContext.scrapedQuotes,
                  knownSellCopper: priceContext.knownSellCopper,
                },
              }
            : {}),
        })
        const shown = shownText(presented)
        const hasCraftRecipe = presented.entries.some((row) => row.kind === 'craftRecipe')
        const soldByTokens =
          title === 'Sold By' || title === 'Vendors'
            ? entry.lineTokens.map((token) => (typeof token === 'number' ? String(token) : token.trim()))
            : undefined
        for (let tokenIndex = 0; tokenIndex < entry.lineTokens.length; tokenIndex += 1) {
          const token = entry.lineTokens[tokenIndex]!
          const text = typeof token === 'number' ? String(token) : token.trim()
          if (title === 'Crafting Recipes' && (hasCraftRecipe || presented.entries.some((row) => row.kind === 'line' && row.text.startsWith('Crafted at')))) {
            continue
          }
          if (title === 'How to Obtain') {
            if (['Quest', 'Type', 'Qty', 'Store', 'Location', 'Stock', 'Price'].includes(text)) {
              continue
            }
            if (
              presented.chips.some(
                (chip) =>
                  (chip.label === 'Price' &&
                    typeof token === 'number' &&
                    chip.valueCopper === token) ||
                  ((chip.label === 'Qty' || chip.label === 'Stock') && chip.value === text),
              )
            ) {
              continue
            }
          }
          if (/^Dispatch Operations\b/i.test(title) || title === 'Dispatch') {
            if (
              /^Dispatch Operations?\b/i.test(text) ||
              /^\d+$/.test(text) ||
              /camp dispatch operations that can reward/i.test(text) ||
              /^Show \d+ more$/i.test(text)
            ) {
              continue
            }
            const dispatchEntry = presented.entries.find((row) => row.kind === 'dispatchOperationList')
            if (dispatchEntry?.kind === 'dispatchOperationList') {
              if (text === 'Required Currency' || text === 'Requirements') continue
              if (/^\d+(?:\.\d+)?%$/.test(text)) continue
              const represented = dispatchEntry.operations.some(
                (operation) =>
                  operation.name === text ||
                  operation.location === text ||
                  operation.details.includes(text) ||
                  operation.requirements.includes(text) ||
                  operation.costs.some((cost) => cost.label === text || cost.amount === text),
              )
              if (represented) continue
            }
          }
          if (/^NPC Trust/i.test(title)) {
            if (
              /^NPC Trust/i.test(text) ||
              /^\d+$/.test(text) ||
              text.includes('NPCs who give this item once their trust') ||
              /^Show \d+ more$/i.test(text)
            ) {
              continue
            }
          }
          if (title === 'Sold By' || title === 'Vendors') {
            if (
              /BlackMarket$/i.test(text) ||
              (/(?:Smuggler|BlackMarket)$/i.test(text) && !/\bat\b/i.test(text)) ||
              (isBarePrice(text) &&
                presented.entries.some((row) => row.kind === 'vendor' && row.prices?.length)) ||
              /^Show all \d+ vendors$/i.test(text)
            ) {
              continue
            }
          }
          if (tokenVisibleInPresentation(text, shown, presented)) {
            continue
          }
          if (
            !tokenVisible(text, shown, entry.title.trim(), presented, {
              soldByTokens,
              tokenIndex,
            })
          ) {
            missing.push(`${item.id} / ${entry.title}: ${text}`)
          }
        }
        for (const line of presented.unsplittable) unsplittable.push(`${item.id} / ${entry.title}: ${line}`)
        if (entry.lineTokens.length > 2 && presented.chips.length === 0 && presented.storedLines.length === 1) {
          const joined = entry.lineTokens.join(' ')
          if (presented.storedLines[0] === joined && !presented.storedLines[0]?.includes('.')) {
            runOn.push(`${item.id} / ${entry.title}: ${joined}`)
          }
        }
      }
      const mergedSections = mergeItemSections(item.sections)
      if (item.vendorLines.length > 0 && !mergedSections.some((entry) => entry.title.trim() === 'Sold By')) {
        const vendorShown = shownText(presentTokenList(item.vendorLines, 'Vendors', priceContext))
        for (const token of item.vendorLines) {
          const text = typeof token === 'number' ? String(token) : token.trim()
          const parts = text.includes(' · ') ? text.split(' · ').map((part) => part.trim()).filter(Boolean) : [text]
          if (
            text &&
            !parts.every((part) =>
              tokenVisible(part, vendorShown, 'Vendors', presentTokenList(item.vendorLines, 'Vendors', priceContext)),
            )
          ) {
            missing.push(`${item.id} / Vendors: ${token}`)
          }
        }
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
