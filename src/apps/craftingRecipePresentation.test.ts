import { describe, expect, test } from 'vitest'
import { presentSection } from '../molecules/catalog/sectionView.ts'

describe('crafting recipe presentation', () => {
  test('lists Power Core alternatives as plain lines, not a colon run-on', () => {
    const presented = presentSection({
      title: 'Crafting Recipes',
      collection: '',
      lines: [],
      lineTokens: [
        'Crafted at',
        'Smith',
        'Materials',
        '20',
        'Abyss Cell',
        'Any',
        '3',
        'Kuku Pot Sealed Item',
        'Power Core - Gate of Collapse, Power Core - Ore of Resipiscence',
      ],
      links: [],
      tables: [],
    })
    const recipe = presented.entries.find((entry) => entry.kind === 'craftRecipe')
    expect(recipe?.kind).toBe('craftRecipe')
    const flat =
      recipe && recipe.kind === 'craftRecipe'
        ? recipe.ingredients
            .flatMap((row) => [row.name, row.quantity, ...(row.alternatives ?? [])])
            .join(' ')
        : ''
    expect(flat).toContain('Kuku Pot Sealed Item')
    expect(flat).toContain('Power Core - Gate of Collapse')
    expect(flat).toContain('Power Core - Ore of Resipiscence')
    expect(flat).not.toMatch(/Kuku Pot Sealed Item: Power Core/)
  })
})