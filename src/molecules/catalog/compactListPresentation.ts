import { CATALOG_COPY } from './catalogCopy.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'
import { presentation } from './sectionViewPrimitives.ts'

const CHANCE_PERCENT_RE = /^\d+(?:\.\d+)?%$/
const SHOW_MORE_RE = /^Show \d+ more$/i

export interface NpcTrustRewardRow {
  npc: string
  location: string
  chanceLabel: string | null
}

export function isNpcTrustSectionTitle(title: string): boolean {
  return /^NPC Trust\b/i.test(title.trim())
}

export function isFoodTrustSectionTitle(title: string): boolean {
  return title.trim() === "Food's Trust Points"
}

export function foodTrustPointsEntryCount(presentation: SectionPresentation): number {
  for (const entry of presentation.entries) {
    if (entry.kind === 'foodTrustList') return entry.rows.length
  }
  const headerChips = presentation.chips.filter((chip) => chip.foodTrustHeaderFavorite).length
  if (headerChips > 0) {
    return presentation.chips.filter((chip) => !chip.foodTrustHeaderFavorite).length
  }
  return presentation.chips.length
}

export function isCompactPairListSectionTitle(title: string): boolean {
  const key = title.trim().toLowerCase()
  return key === 'dropped by' || key === 'quest rewards' || key === 'lying in the world'
}

export function parseNpcTrustRewardTokens(tokens: readonly (string | number)[]): {
  intro: string
  rows: NpcTrustRewardRow[]
} {
  const cleaned = tokens.map((token) => String(token).trim()).filter(Boolean)
  let index = 0
  while (index < cleaned.length && /^NPC Trust/i.test(cleaned[index]!)) index += 1
  while (index < cleaned.length && /^\d+$/.test(cleaned[index]!)) index += 1

  let intro: string = CATALOG_COPY.npcTrustRewardIntro
  if (index < cleaned.length) {
    const candidate = cleaned[index]!
    if (candidate.length >= 48 || /\.\s/.test(candidate)) {
      intro = candidate
      index += 1
    }
  }

  const rows: NpcTrustRewardRow[] = []
  while (index < cleaned.length) {
    const token = cleaned[index]!
    if (SHOW_MORE_RE.test(token)) {
      index += 1
      continue
    }
    const place = cleaned[index + 1]
    const chance = cleaned[index + 2]
    if (place && chance && CHANCE_PERCENT_RE.test(chance)) {
      rows.push({
        npc: token,
        location: place,
        chanceLabel: CATALOG_COPY.npcTrustChanceLabel(chance),
      })
      index += 3
      continue
    }
    rows.push({ npc: token, location: '', chanceLabel: null })
    index += 1
  }
  return { intro, rows }
}

export function parseNameDetailPairTokens(tokens: readonly (string | number)[]): string[][] {
  const cleaned = tokens
    .map((token) => String(token).trim())
    .filter((token) => token && !SHOW_MORE_RE.test(token))
  const rows: string[][] = []
  for (let index = 0; index < cleaned.length; index += 1) {
    const name = cleaned[index]!
    const detail = cleaned[index + 1]
    if (detail && /%|chance|per kill|spots on the map/i.test(detail)) {
      rows.push([name, detail])
      index += 1
      continue
    }
    rows.push([name, ''])
  }
  return rows
}

export function presentNpcTrustRewardSection(tokens: readonly (string | number)[]): SectionPresentation {
  const { intro, rows } = parseNpcTrustRewardTokens(tokens)
  const entries: SectionEntry[] = [{ kind: 'npcTrustList', intro, rows }]
  const storedLines = rows.map((row) =>
    [row.npc, row.location, row.chanceLabel].filter(Boolean).join(' · '),
  )
  return presentation([], storedLines, [], entries)
}

export function presentCompactPairListSection(
  tokens: readonly (string | number)[],
  title: string,
): SectionPresentation {
  const rows = parseNameDetailPairTokens(tokens)
  const lower = title.trim().toLowerCase()
  const columns =
    lower === 'dropped by'
      ? [
          { id: 'source', label: CATALOG_COPY.dropSourceColumnSource, align: 'left' as const },
          { id: 'details', label: CATALOG_COPY.dropSourceColumnDetails, align: 'left' as const },
        ]
      : [
          { id: 'source', label: 'Source', align: 'left' as const },
          { id: 'details', label: 'Details', align: 'left' as const },
        ]
  const entries: SectionEntry[] = [{ kind: 'entryTable', columns, rows }]
  const storedLines = rows.map((cells) => cells.filter(Boolean).join(' · '))
  return presentation([], storedLines, [], entries)
}

export function structuredListEntryCount(presentation: SectionPresentation): number {
  for (const entry of presentation.entries) {
    if (entry.kind === 'npcTrustList') return entry.rows.length
    if (entry.kind === 'entryTable') return entry.rows.length
    if (entry.kind === 'foodTrustList') return entry.rows.length
    if (entry.kind === 'dispatchOperationList') {
      return entry.declaredOperationCount ?? entry.operations.length
    }
    if (entry.kind === 'compactRow') return presentation.entries.filter((e) => e.kind === 'compactRow').length
  }
  return 0
}