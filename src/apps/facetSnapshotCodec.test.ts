import { describe, expect, test } from 'vitest'
import { deserializeFacetSnapshot, serializeFacetSnapshot } from '../plugs/sqlite/facetSnapshotCodec.ts'

describe('facetSnapshotCodec', () => {
  test('round-trips facet snapshot maps', () => {
    const snapshot = {
      totalMatching: 3,
      counts: {
        category: new Map([['weapons', 2], ['armor', 1]]),
        subcategory: new Map([['', 1]]),
        rarity: new Map([['rare', 1]]),
        usableOn: new Map(),
        metric: new Map([['attack', 2]]),
        character: new Map([['Kliff', 1]]),
        dlc: new Map([['base', 3]]),
        quest: new Map([['other', 3]]),
        acquisitionStatus: new Map([['', 2]]),
      },
    }
    const serialized = serializeFacetSnapshot(snapshot)
    const restored = deserializeFacetSnapshot(serialized)
    expect(restored.totalMatching).toBe(3)
    expect(restored.counts.category.get('weapons')).toBe(2)
    expect(restored.counts.dlc.get('base')).toBe(3)
  })
})