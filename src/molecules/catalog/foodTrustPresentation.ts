import { PLUS_TOKEN } from './sectionViewPrimitives.ts'
import { formatIntegerForDisplay } from './presentationCopy.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'
import type { SortDirection } from '../ui/tableDataSort.ts'
import { presentation } from './sectionViewPrimitives.ts'

export interface FoodTrustRow {
  name: string
  /** Parsed trust points when the stored token is +digits; otherwise null. */
  points: number | null
  /** User-facing points cell (never fabricated when points is null). */
  pointsLabel: string
}

const SHOW_MORE_RE = /^Show \d+ more$/i

export function parseFoodTrustRows(tokens: readonly (string | number)[]): FoodTrustRow[] {
  const cleaned = tokens
    .map((token) => String(token).trim())
    .filter((token) => token && !SHOW_MORE_RE.test(token))
  const rows: FoodTrustRow[] = []
  for (let index = 0; index < cleaned.length - 1; index += 2) {
    const name = cleaned[index]!
    const rawPoints = cleaned[index + 1]!
    if (PLUS_TOKEN.test(rawPoints)) {
      const numeric = Number(rawPoints.replace(/^\+/, '').replace(/,/g, ''))
      rows.push({
        name,
        points: Number.isFinite(numeric) ? numeric : null,
        pointsLabel: Number.isFinite(numeric) ? `+${formatIntegerForDisplay(numeric)}` : rawPoints,
      })
      continue
    }
    rows.push({
      name,
      points: null,
      pointsLabel: rawPoints.trim() || 'Unknown',
    })
  }
  return rows
}

export function presentFoodTrustSection(tokens: readonly (string | number)[]): SectionPresentation {
  const rows = parseFoodTrustRows(tokens)
  const entries: SectionEntry[] = [{ kind: 'foodTrustList', rows }]
  const storedLines = rows.map((row) => `${row.name} ${row.pointsLabel}`.trim())
  return presentation([], storedLines, [], entries)
}

export function compareFoodTrustPoints(left: FoodTrustRow, right: FoodTrustRow, direction: SortDirection): number {
  const sign = direction === 'asc' ? 1 : -1
  const leftKnown = left.points != null
  const rightKnown = right.points != null
  if (!leftKnown && !rightKnown) return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  if (!leftKnown) return 1
  if (!rightKnown) return -1
  const leftPts = left.points!
  const rightPts = right.points!
  if (leftPts !== rightPts) return sign * (leftPts - rightPts)
  return left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
}

export function compareFoodTrustNames(left: FoodTrustRow, right: FoodTrustRow, direction: SortDirection): number {
  const sign = direction === 'asc' ? 1 : -1
  const byName = left.name.localeCompare(right.name, undefined, { sensitivity: 'base' })
  if (byName !== 0) return sign * byName
  const leftKnown = left.points != null
  const rightKnown = right.points != null
  if (!leftKnown && !rightKnown) return 0
  if (!leftKnown) return 1
  if (!rightKnown) return -1
  return (left.points ?? 0) - (right.points ?? 0)
}

export function foodTrustRowMatchesSearch(row: FoodTrustRow, normalizedQuery: string): boolean {
  return row.name.toLowerCase().includes(normalizedQuery)
}