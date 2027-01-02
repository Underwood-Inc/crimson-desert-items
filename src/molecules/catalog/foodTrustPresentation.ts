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
  /** Favorite Food boost when this row is the pet's favorite (list points stay in pointsLabel). */
  favoriteTrustPoints?: number
}

const SHOW_MORE_RE = /^Show \d+ more$/i

function parseFavoriteRowLink(link: string): number | null {
  const match = /^favorite:(\d+)$/.exec(link.trim())
  return match ? Number(match[1]) : null
}

export function parseFoodTrustRows(
  tokens: readonly (string | number)[],
  links: readonly string[] = [],
): FoodTrustRow[] {
  const cleaned = tokens
    .map((token) => String(token).trim())
    .filter((token) => token && !SHOW_MORE_RE.test(token))
  const rows: FoodTrustRow[] = []
  let linkRow = 0
  for (let index = 0; index < cleaned.length - 1; index += 2) {
    const name = cleaned[index]!
    const rawPoints = cleaned[index + 1]!
    const favoriteTrustPoints = parseFavoriteRowLink(links[linkRow] ?? '')
    if (PLUS_TOKEN.test(rawPoints)) {
      const numeric = Number(rawPoints.replace(/^\+/, '').replace(/,/g, ''))
      rows.push({
        name,
        points: Number.isFinite(numeric) ? numeric : null,
        pointsLabel: Number.isFinite(numeric) ? `+${formatIntegerForDisplay(numeric)}` : rawPoints,
        ...(favoriteTrustPoints != null ? { favoriteTrustPoints } : {}),
      })
      linkRow += 1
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

export function presentFoodTrustSection(
  tokens: readonly (string | number)[],
  links: readonly string[] = [],
  headerFavorite?: { name: string; points: number } | null,
): SectionPresentation {
  const rows = parseFoodTrustRows(tokens, links)
  const favoriteOnListRow =
    headerFavorite?.name != null &&
    rows.some(
      (row) => row.name === headerFavorite.name && row.favoriteTrustPoints != null,
    )
  const resolvedHeaderFavorite =
    headerFavorite?.name && !favoriteOnListRow ? headerFavorite : null
  const entries: SectionEntry[] = [
    {
      kind: 'foodTrustList',
      rows,
      ...(resolvedHeaderFavorite ? { headerFavorite: resolvedHeaderFavorite } : {}),
    },
  ]
  const storedLines = [
    ...(resolvedHeaderFavorite
      ? [`Favorite food ${resolvedHeaderFavorite.name} +${resolvedHeaderFavorite.points}`]
      : []),
    ...rows.map((row) => {
      const fav = row.favoriteTrustPoints != null ? ` (Favorite +${row.favoriteTrustPoints})` : ''
      return `${row.name} ${row.pointsLabel}${fav}`.trim()
    }),
  ]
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
  const q = normalizedQuery
  if (row.name.toLowerCase().includes(q)) return true
  if (row.favoriteTrustPoints != null && `favorite +${row.favoriteTrustPoints}`.includes(q)) return true
  return false
}