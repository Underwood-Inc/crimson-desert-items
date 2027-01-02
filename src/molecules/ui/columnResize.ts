/** Pure column width math, grid/table derivation, and localStorage helpers. */

export const COLUMN_RESIZE_STORAGE_VERSION = 1
export const COLUMN_RESIZE_STORAGE_PREFIX = 'cd-items:column-widths'

export type ColumnFillBehavior = 'grow' | 'fixed'

export interface ColumnResizeSpec {
  id: string
  label: string
  defaultWidthPx: number
  minWidthPx?: number
  maxWidthPx?: number
  /** When the table fills its container, `fixed` columns keep their stored width (clamped); `grow` absorbs the rest. */
  fillBehavior?: ColumnFillBehavior
}

export const DEFAULT_MIN_COLUMN_WIDTH_PX = 48
export const DEFAULT_MAX_COLUMN_WIDTH_PX = 960
export const COLUMN_RESIZE_KEYBOARD_STEP_PX = 16

export function columnMinWidth(spec: ColumnResizeSpec): number {
  return spec.minWidthPx ?? DEFAULT_MIN_COLUMN_WIDTH_PX
}

export function columnMaxWidth(spec: ColumnResizeSpec): number {
  return spec.maxWidthPx ?? DEFAULT_MAX_COLUMN_WIDTH_PX
}

export function clampColumnWidth(width: number, spec: ColumnResizeSpec): number {
  const min = columnMinWidth(spec)
  const max = columnMaxWidth(spec)
  if (!Number.isFinite(width)) return spec.defaultWidthPx
  return Math.min(max, Math.max(min, Math.round(width)))
}

export function resizeColumnByDelta(currentWidth: number, deltaPx: number, spec: ColumnResizeSpec): number {
  return clampColumnWidth(currentWidth + deltaPx, spec)
}

export function defaultColumnWidths(specs: ColumnResizeSpec[]): number[] {
  return specs.map((spec) => spec.defaultWidthPx)
}

export function resetColumnAtIndex(widths: number[], index: number, specs: ColumnResizeSpec[]): number[] {
  if (index < 0 || index >= specs.length) return [...widths]
  const next = [...widths]
  next[index] = specs[index]!.defaultWidthPx
  return next
}

export function resetAllColumnWidths(specs: ColumnResizeSpec[]): number[] {
  return defaultColumnWidths(specs)
}

export function normalizeStoredWidths(
  stored: number[] | null | undefined,
  specs: ColumnResizeSpec[],
): number[] {
  const defaults = defaultColumnWidths(specs)
  if (!stored || stored.length !== specs.length) return defaults
  return specs.map((spec, index) => clampColumnWidth(stored[index] ?? spec.defaultWidthPx, spec))
}

export function storageKeyForTable(tableId: string, layoutKey: string): string {
  return `${COLUMN_RESIZE_STORAGE_PREFIX}:v${COLUMN_RESIZE_STORAGE_VERSION}:${tableId}:${layoutKey}`
}

export function serializeColumnWidths(widths: number[]): string {
  return JSON.stringify(widths)
}

export function deserializeColumnWidths(raw: string | null, specs: ColumnResizeSpec[]): number[] | null {
  if (raw == null || raw === '') return null
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return null
    const numbers = parsed.map((value) => (typeof value === 'number' ? value : Number.NaN))
    if (numbers.some((value) => !Number.isFinite(value))) return null
    if (numbers.length !== specs.length) return null
    return normalizeStoredWidths(numbers, specs)
  } catch {
    return null
  }
}

export function readColumnWidthsFromStorage(
  tableId: string,
  layoutKey: string,
  specs: ColumnResizeSpec[],
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): number[] {
  if (!storage) return defaultColumnWidths(specs)
  const key = storageKeyForTable(tableId, layoutKey)
  const restored = deserializeColumnWidths(storage.getItem(key), specs)
  return restored ?? defaultColumnWidths(specs)
}

export function writeColumnWidthsToStorage(
  tableId: string,
  layoutKey: string,
  widths: number[],
  storage: Pick<Storage, 'setItem'> | null = typeof localStorage !== 'undefined' ? localStorage : null,
): void {
  if (!storage) return
  const key = storageKeyForTable(tableId, layoutKey)
  try {
    storage.setItem(key, serializeColumnWidths(widths))
  } catch {
    /* quota or private mode — ignore */
  }
}

/** Pixel track list for CSS grid tables with a leading fixed column (e.g. icon). */
export function buildGridTemplateColumns(
  leadingFixedPx: number,
  columnWidthsPx: number[],
): string {
  const tracks = columnWidthsPx.map((width) => `${Math.round(width)}px`)
  if (leadingFixedPx > 0) {
    return [`${Math.round(leadingFixedPx)}px`, ...tracks].join(' ')
  }
  return tracks.join(' ')
}

export function sumGridTableMinWidthPx(
  leadingFixedPx: number,
  gapPx: number,
  columnWidthsPx: number[],
  horizontalPaddingPx = 0,
): number {
  const trackCount = (leadingFixedPx > 0 ? 1 : 0) + columnWidthsPx.length
  const gapCount = Math.max(0, trackCount - 1)
  const gaps = gapCount * Math.max(0, gapPx)
  const columns = columnWidthsPx.reduce((sum, width) => sum + width, 0)
  return Math.round(leadingFixedPx + columns + gaps + horizontalPaddingPx)
}

export function buildTableLayoutWidthPx(columnWidthsPx: number[], horizontalPaddingPx = 0): number {
  const columns = columnWidthsPx.reduce((sum, width) => sum + width, 0)
  return Math.round(columns + horizontalPaddingPx)
}

/** Fit resizable columns to a container width; fixed columns stay readable, grow columns take the remainder. */
export function fitColumnsToContainer(
  containerWidth: number,
  specs: ColumnResizeSpec[],
  storedWidths: number[],
): number[] {
  const normalized = normalizeStoredWidths(storedWidths, specs)
  if (!Number.isFinite(containerWidth) || containerWidth <= 0 || specs.length === 0) {
    return normalized
  }

  const hasFill = specs.some((spec) => spec.fillBehavior != null)
  if (!hasFill) {
    const total = buildTableLayoutWidthPx(normalized)
    if (total <= containerWidth) return normalized
    const scale = containerWidth / total
    return specs.map((spec, index) => clampColumnWidth(normalized[index]! * scale, spec))
  }

  const growIndexes = specs
    .map((spec, index) => (spec.fillBehavior === 'grow' ? index : -1))
    .filter((index) => index >= 0)
  const fixedIndexes = specs
    .map((spec, index) => (spec.fillBehavior === 'fixed' ? index : -1))
    .filter((index) => index >= 0)

  const result = [...normalized]
  let fixedSum = 0
  for (const index of fixedIndexes) {
    result[index] = clampColumnWidth(normalized[index]!, specs[index]!)
    fixedSum += result[index]!
  }

  const soleGrow = growIndexes.length === 1 ? growIndexes[0]! : -1
  if (soleGrow >= 0) {
    const growSpec = specs[soleGrow]!
    let growWidth = containerWidth - fixedSum
    growWidth = clampColumnWidth(growWidth, growSpec)
    if (growWidth + fixedSum > containerWidth) {
      for (const index of fixedIndexes) {
        result[index] = columnMinWidth(specs[index]!)
      }
      fixedSum = fixedIndexes.reduce((sum, index) => sum + result[index]!, 0)
      growWidth = clampColumnWidth(containerWidth - fixedSum, growSpec)
    }
    result[soleGrow] = growWidth
    return result
  }

  let total = buildTableLayoutWidthPx(result)
  if (growIndexes.length > 1 && total < containerWidth) {
    const extra = containerWidth - total
    const share = extra / growIndexes.length
    for (const index of growIndexes) {
      result[index] = clampColumnWidth((result[index] ?? 0) + share, specs[index]!)
    }
    return result
  }

  if (total <= containerWidth) return result
  const scale = containerWidth / total
  return specs.map((spec, index) => clampColumnWidth(result[index]! * scale, spec))
}