import { describe, expect, test } from 'vitest'
import {
  isProgressionCraftingDetailTitle,
  partitionEmbeddedDetailSections,
} from '../molecules/catalog/embeddedDetailColumns.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

describe('embedded detail column plan', () => {
  test('progression titles route to the crafting column', () => {
    expect(isProgressionCraftingDetailTitle(CATALOG_COPY.refinement)).toBe(true)
    expect(isProgressionCraftingDetailTitle('Crafting Recipes')).toBe(true)
    expect(isProgressionCraftingDetailTitle('Used In')).toBe(true)
    expect(isProgressionCraftingDetailTitle(CATALOG_COPY.description)).toBe(false)
    expect(isProgressionCraftingDetailTitle(CATALOG_COPY.metrics)).toBe(false)
  })

  test('falls back to single column when no progression sections exist', () => {
    const sections = [
      { title: CATALOG_COPY.description, kind: 'text' as const },
      { title: CATALOG_COPY.metrics, kind: 'node' as const },
    ]
    const plan = partitionEmbeddedDetailSections(sections)
    expect(plan.twoColumn).toBe(false)
    expect(plan.left).toHaveLength(2)
    expect(plan.right).toHaveLength(0)
  })

  test('splits complementary groups when refinement or crafting is present', () => {
    const sections = [
      { title: CATALOG_COPY.description, id: 1 },
      { title: CATALOG_COPY.refinement, id: 2 },
      { title: CATALOG_COPY.acquisition, id: 3 },
      { title: 'Crafting Recipes', id: 4 },
    ]
    const plan = partitionEmbeddedDetailSections(sections)
    expect(plan.twoColumn).toBe(true)
    expect(plan.left.map((s) => s.id)).toEqual([1, 3])
    expect(plan.right.map((s) => s.id)).toEqual([2, 4])
  })
})