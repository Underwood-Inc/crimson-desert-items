import { countHighlightMatches, type HighlightPattern } from './highlightPattern.ts'

export interface DetailSectionHighlightModel {
  kind: 'text' | 'list' | 'table' | 'node'
  text?: string
  items?: readonly string[]
  rows?: ReadonlyArray<ReadonlyArray<string | { text: string }>>
  accordionSearchTexts?: readonly string[]
}

export function detailSectionPlainTexts(section: DetailSectionHighlightModel): string[] {
  if (section.accordionSearchTexts && section.accordionSearchTexts.length > 0) {
    return [...section.accordionSearchTexts]
  }
  if (section.kind === 'text' && section.text) return [section.text]
  if (section.kind === 'list' && section.items) return [...section.items]
  if (section.kind === 'table' && section.rows) {
    return section.rows.flatMap((row) =>
      row.map((cell) => (typeof cell === 'string' ? cell : cell.text)),
    )
  }
  return []
}

export function detailSectionSearchHitCount(
  section: DetailSectionHighlightModel,
  patterns: readonly HighlightPattern[],
): number {
  if (patterns.length === 0) return 0
  return detailSectionPlainTexts(section).reduce(
    (total, text) => total + countHighlightMatches(text, patterns),
    0,
  )
}

export function detailSectionSearchBadge(
  hitCount: number,
  defaultExpanded: boolean,
): string | null {
  if (hitCount <= 0 || defaultExpanded) return null
  return hitCount === 1 ? '1 match' : `${hitCount} matches`
}