import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  buildTrustFoodLinesFromTrust,
  derivedFavoriteFoodEntries,
  expectedTrustFoodEntries,
  loadPetTrustDataset,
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

  test('beaver trust lines: branches +100, Fruit +35 is sole favorite-tier row', () => {
    const rows = expectedTrustFoodEntries(pets.beaver.trust)
    expect(rows).toEqual([
      { name: 'Rough Tree Branch', points: 100, favorite: false },
      { name: 'Rough and Sturdy Tree Branch', points: 100, favorite: false },
      { name: 'Fruit', points: 35, favorite: true },
    ])
    expect(derivedFavoriteFoodEntries(pets.beaver.trust)).toEqual([{ name: 'Fruit', points: 35, favorite: true }])
    const { links } = buildTrustFoodLinesFromTrust(pets.beaver.trust)
    expect(links).toEqual(['', '', 'favorite'])
  })

  test('Fruit is a food group label, not a catalog item id', () => {
    const beaver = pets.beaver.trust.items.find((row: { groupName?: string }) => row.groupName === 'Fruit')
    expect(beaver?.groupKey).toBe(17679)
    expect(beaver?.points).toBe(35)
  })
})