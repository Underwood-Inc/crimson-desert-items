import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  loadPetTrustDataset,
  mergeTrustFoodLines,
  trustItemsToLineTokens,
} from '../../scripts/lib/petTrustSections.mjs'
import { loadGameItemKeys } from '../../scripts/lib/catalogItemIntegrity.mjs'

const EVIDENCE = JSON.parse(
  readFileSync(
    fileURLToPath(new URL('../../data/scraped/game-item-key-evidence.json', import.meta.url)),
    'utf8',
  ),
)

describe('pet trust food keys 1004459–1004462', () => {
  const keys = loadGameItemKeys()
  const pets = loadPetTrustDataset()

  test.each([
    ['1004459', 'Rough Tree Branch', 'beaver', 1004459],
    ['1004460', 'Rough and Sturdy Tree Branch', 'beaver', 1004460],
    ['1004461', 'Rough Bamboo Stalk', 'red-panda', 1004461],
    ['1004462', 'Rough and Sturdy Bamboo Stalk', 'red-panda', 1004462],
  ] as const)('key %s → %s (%s trust)', (key, expectedName, slug, itemKey) => {
    expect(EVIDENCE.keys[key].displayName).toBe(expectedName)
    expect(EVIDENCE.keys[key].catalogItemId).toBeTruthy()
    expect(keys[key]?.name).toBe(expectedName)
    const pet = pets[slug]
    const entry = pet.trust.items.find((row: { itemKey?: number }) => row.itemKey === itemKey)
    expect(entry?.itemName).toBe(expectedName)
    expect(entry?.points).toBe(100)
  })

  test('beaver trust lines have no duplicate +100 branch rows', () => {
    const trustTokens = trustItemsToLineTokens(pets.beaver.trust)
    expect(trustTokens).toEqual([
      'Rough Tree Branch',
      '+100',
      'Rough and Sturdy Tree Branch',
      '+100',
      'Fruit',
      '+35',
    ])
    const broken = [
      'Item #1004459',
      '+100',
      'Fruit',
      '+35',
      'Item #1004459',
      '+100',
      'Item #1004460',
      '+100',
      'Raspberry',
      '+35',
    ]
    const merged = mergeTrustFoodLines(broken, pets.beaver.trust)
    let branchPlus100 = 0
    for (let i = 0; i < merged.length - 1; i += 2) {
      if (merged[i] === 'Rough Tree Branch' && merged[i + 1] === '+100') branchPlus100 += 1
    }
    expect(branchPlus100).toBe(1)
    expect(merged).not.toContain('Item #1004459')
    expect(merged[0]).toBe('Rough Tree Branch')
    expect(merged[2]).toBe('Rough and Sturdy Tree Branch')
    expect(merged[4]).toBe('Fruit')
  })

  test('Fruit is a food group label, not a catalog item id', () => {
    const beaver = pets.beaver.trust.items.find((row: { groupName?: string }) => row.groupName === 'Fruit')
    expect(beaver?.groupKey).toBe(17679)
    expect(beaver?.points).toBe(35)
  })
})