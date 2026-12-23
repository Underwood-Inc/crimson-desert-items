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
    const text = presented.entries
      .filter((entry) => entry.kind === 'line')
      .map((entry) => entry.text)
      .join('\n')
    expect(text).toContain('Any 3 of the following can satisfy this requirement (Kuku Pot Sealed Item):')
    expect(text).toContain('• Power Core - Gate of Collapse')
    expect(text).not.toMatch(/Kuku Pot Sealed Item: Power Core/)
  })
})