import { describe, expect, test } from 'vitest'
import {
  buildGridTemplateColumns,
  clampColumnWidth,
  defaultColumnWidths,
  deserializeColumnWidths,
  normalizeStoredWidths,
  readColumnWidthsFromStorage,
  resetColumnAtIndex,
  resizeColumnByDelta,
  serializeColumnWidths,
  storageKeyForTable,
  sumGridTableMinWidthPx,
  fitColumnsToContainer,
  writeColumnWidthsToStorage,
  type ColumnResizeSpec,
} from './columnResize.ts'

const specs: ColumnResizeSpec[] = [
  { id: 'name', label: 'Name', defaultWidthPx: 200, minWidthPx: 80, maxWidthPx: 400 },
  { id: 'slot', label: 'Slot', defaultWidthPx: 100, minWidthPx: 60, maxWidthPx: 200 },
]

function memoryStorage(): Storage {
  const map = new Map<string, string>()
  return {
    get length() {
      return map.size
    },
    clear() {
      map.clear()
    },
    getItem(key: string) {
      return map.get(key) ?? null
    },
    key(index: number) {
      return [...map.keys()][index] ?? null
    },
    removeItem(key: string) {
      map.delete(key)
    },
    setItem(key: string, value: string) {
      map.set(key, value)
    },
  }
}

describe('columnResize molecule', () => {
  test('clamps widths to min and max', () => {
    expect(clampColumnWidth(10, specs[0]!)).toBe(80)
    expect(clampColumnWidth(999, specs[0]!)).toBe(400)
    expect(clampColumnWidth(220, specs[0]!)).toBe(220)
  })

  test('applies resize delta with clamping', () => {
    expect(resizeColumnByDelta(200, 40, specs[0]!)).toBe(240)
    expect(resizeColumnByDelta(200, -500, specs[0]!)).toBe(80)
  })

  test('resets one column to its default', () => {
    const widths = [300, 140]
    expect(resetColumnAtIndex(widths, 0, specs)).toEqual([200, 140])
  })

  test('ignores corrupt storage and length mismatches', () => {
    expect(deserializeColumnWidths('{', specs)).toBeNull()
    expect(deserializeColumnWidths('[1,2,3]', specs)).toBeNull()
    expect(normalizeStoredWidths([1], specs)).toEqual(defaultColumnWidths(specs))
    expect(normalizeStoredWidths([1, 2], specs)).toEqual([80, 60])
  })

  test('serializes and reads widths from storage', () => {
    const storage = memoryStorage()
    const key = storageKeyForTable('catalog', 'wide')
    writeColumnWidthsToStorage('catalog', 'wide', [240, 120], storage)
    expect(storage.getItem(key)).toBe(serializeColumnWidths([240, 120]))
    expect(readColumnWidthsFromStorage('catalog', 'wide', specs, storage)).toEqual([240, 120])
  })

  test('builds grid tracks with leading icon column', () => {
    expect(buildGridTemplateColumns(52, [200, 100])).toBe('52px 200px 100px')
    expect(sumGridTableMinWidthPx(52, 8, [200, 100], 24)).toBe(52 + 200 + 100 + 8 * 2 + 24)
  })

  test('fitColumnsToContainer shares spare width across multiple grow columns', () => {
    const compareSpecs: ColumnResizeSpec[] = [
      { id: 'metric', label: 'Metric', defaultWidthPx: 132, minWidthPx: 88, maxWidthPx: 280, fillBehavior: 'fixed' },
      { id: 'a', label: 'A', defaultWidthPx: 128, minWidthPx: 72, maxWidthPx: 720, fillBehavior: 'grow' },
      { id: 'b', label: 'B', defaultWidthPx: 128, minWidthPx: 72, maxWidthPx: 720, fillBehavior: 'grow' },
    ]
    const stored = [132, 128, 128]
    const fitted = fitColumnsToContainer(420, compareSpecs, stored)
    expect(fitted[0]).toBe(132)
    expect(fitted[1]! + fitted[2]!).toBe(420 - 132)
    expect(fitted[1]).toBe(fitted[2])
  })
})