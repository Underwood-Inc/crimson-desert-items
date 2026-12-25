import { CATALOG_COPY } from './catalogCopy.ts'
import type { SectionEntry, SectionPresentation } from './sectionPresentationTypes.ts'
import { presentation } from './sectionViewPrimitives.ts'

const CHANCE_PERCENT_RE = /^\d+(?:\.\d+)?%$/
const SHOW_MORE_RE = /^Show \d+ more$/i

export interface DispatchOperationCost {
  label: string
  amount: string
}

export interface DispatchOperationView {
  name: string
  location: string
  chanceLabel: string | null
  details: string[]
  costs: DispatchOperationCost[]
  requirements: string[]
}

export function isDispatchSectionTitle(title: string): boolean {
  const trimmed = title.trim()
  return trimmed === 'Dispatch' || /^Dispatch Operations\b/i.test(trimmed)
}

export function normalizeDispatchSectionTitle(_title: string): string {
  return 'Dispatch Operations'
}

function peekOperationStart(cleaned: string[], index: number): boolean {
  const name = cleaned[index]
  const location = cleaned[index + 1]
  const chance = cleaned[index + 2]
  if (!name || !location || !chance) return false
  if (SHOW_MORE_RE.test(name)) return false
  return CHANCE_PERCENT_RE.test(chance)
}

export function parseDispatchOperationTokens(tokens: readonly (string | number)[]): {
  intro: string
  operations: DispatchOperationView[]
  declaredOperationCount: number | null
} {
  const cleaned = tokens.map((token) => String(token).trim()).filter(Boolean)
  let index = 0

  while (index < cleaned.length && /^Dispatch Operations?\b/i.test(cleaned[index]!)) index += 1
  let declaredOperationCount: number | null = null
  if (index < cleaned.length && /^\d+$/.test(cleaned[index]!)) {
    declaredOperationCount = Number.parseInt(cleaned[index]!, 10)
    index += 1
  }

  let intro: string = CATALOG_COPY.dispatchOperationsIntro
  if (index < cleaned.length) {
    const candidate = cleaned[index]!
    if (candidate.length >= 40 || /camp dispatch/i.test(candidate)) {
      intro = candidate
      index += 1
    }
  }

  const operations: DispatchOperationView[] = []

  while (index < cleaned.length) {
    if (SHOW_MORE_RE.test(cleaned[index]!)) {
      index += 1
      continue
    }
    if (!peekOperationStart(cleaned, index)) {
      index += 1
      continue
    }

    const name = cleaned[index]!
    const location = cleaned[index + 1]!
    const chance = cleaned[index + 2]!
    index += 3

    const details: string[] = []
    const costs: DispatchOperationCost[] = []
    const requirements: string[] = []

    while (index < cleaned.length) {
      if (SHOW_MORE_RE.test(cleaned[index]!)) {
        index += 1
        break
      }
      if (peekOperationStart(cleaned, index)) break

      const token = cleaned[index]!

      if (token === 'Required Currency') {
        index += 1
        while (index < cleaned.length && !peekOperationStart(cleaned, index) && cleaned[index] !== 'Requirements') {
          const label = cleaned[index]!
          const amount = cleaned[index + 1]
          if (amount && /^x/i.test(amount)) {
            costs.push({ label, amount })
            index += 2
            continue
          }
          index += 1
        }
        continue
      }

      if (token === 'Requirements') {
        index += 1
        while (index < cleaned.length && !peekOperationStart(cleaned, index) && cleaned[index] !== 'Requirements') {
          if (!SHOW_MORE_RE.test(cleaned[index]!)) requirements.push(cleaned[index]!)
          index += 1
        }
        continue
      }

      if (
        /^Required Members:/i.test(token) ||
        /^Task Time:/i.test(token) ||
        /^Reward rolls:/i.test(token) ||
        token === 'Repeatable' ||
        /^Reward goes to /i.test(token)
      ) {
        details.push(token)
        index += 1
        continue
      }

      index += 1
    }

    operations.push({
      name,
      location,
      chanceLabel: CHANCE_PERCENT_RE.test(chance) ? CATALOG_COPY.dispatchChanceLabel(chance) : null,
      details,
      costs,
      requirements,
    })
  }

  return { intro, operations, declaredOperationCount }
}

export function presentDispatchOperationsSection(
  tokens: readonly (string | number)[],
): SectionPresentation {
  const { intro, operations, declaredOperationCount } = parseDispatchOperationTokens(tokens)
  const entries: SectionEntry[] = [
    { kind: 'dispatchOperationList', intro, operations, declaredOperationCount },
  ]
  const storedLines = operations.map((operation) =>
    [operation.name, operation.location, operation.chanceLabel, ...operation.details]
      .filter(Boolean)
      .join(' · '),
  )
  return presentation([], storedLines, [], entries)
}

export function dispatchOperationCount(presentation: SectionPresentation): number {
  const entry = presentation.entries.find((row) => row.kind === 'dispatchOperationList')
  if (entry?.kind !== 'dispatchOperationList') return 0
  return entry.declaredOperationCount ?? entry.operations.length
}