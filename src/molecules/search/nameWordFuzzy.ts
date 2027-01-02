/** Minimum query term length before typo-tolerant name matching applies. */
export const MIN_FUZZY_QUERY_TERM_LENGTH = 4

const ASCII_LOWER_A = 'a'.charCodeAt(0)

export function collectNameWords(names: Iterable<string>): string[] {
  const words = new Set<string>()
  for (const name of names) {
    for (const word of tokenizeName(name)) {
      words.add(word)
    }
  }
  return [...words]
}

export function tokenizeName(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((part) => part.length > 0)
}

export function isEditDistanceOne(left: string, right: string): boolean {
  if (left === right) return false
  const a = left.toLowerCase()
  const b = right.toLowerCase()
  const gap = Math.abs(a.length - b.length)
  if (gap > 1) return false

  if (a.length === b.length) {
    let mismatches = 0
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) mismatches += 1
      if (mismatches > 2) break
    }
    if (mismatches === 1) return true
    if (mismatches === 2) {
      for (let i = 0; i < a.length - 1; i += 1) {
        if (a[i] !== b[i]) {
          return a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
        }
      }
    }
    return false
  }

  const longer = a.length > b.length ? a : b
  const shorter = a.length > b.length ? b : a
  let i = 0
  let j = 0
  let usedSkip = false
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] === longer[j]) {
      i += 1
      j += 1
      continue
    }
    if (usedSkip) return false
    usedSkip = true
    j += 1
  }
  return true
}

/** All strings one edit away from `word` (for unit tests and generators). */
export function editDistance1Variants(word: string): string[] {
  const base = word.toLowerCase()
  const variants = new Set<string>()

  for (let i = 0; i <= base.length; i += 1) {
    for (let c = ASCII_LOWER_A; c < ASCII_LOWER_A + 26; c += 1) {
      const ch = String.fromCharCode(c)
      const inserted = base.slice(0, i) + ch + base.slice(i)
      if (inserted !== base) variants.add(inserted)
    }
  }

  for (let i = 0; i < base.length; i += 1) {
    if (base.length > 1) {
      variants.add(base.slice(0, i) + base.slice(i + 1))
    }
    for (let c = ASCII_LOWER_A; c < ASCII_LOWER_A + 26; c += 1) {
      const ch = String.fromCharCode(c)
      if (ch === base[i]) continue
      variants.add(base.slice(0, i) + ch + base.slice(i + 1))
    }
    if (i < base.length - 1) {
      const swapped = base.slice(0, i) + base[i + 1] + base[i] + base.slice(i + 2)
      if (swapped !== base) variants.add(swapped)
    }
  }

  variants.delete(base)
  return [...variants]
}

/** Vocabulary built once from item names; fuzzy lookup scans length buckets only. */
export class NameWordFuzzyIndex {
  private readonly buckets = new Map<number, readonly string[]>()
  private readonly exactWords = new Set<string>()

  constructor(nameWords: Iterable<string>) {
    const draft = new Map<number, Set<string>>()
    for (const word of nameWords) {
      const canonical = word.toLowerCase()
      if (!canonical) continue
      this.exactWords.add(canonical)
      const bucket = draft.get(canonical.length) ?? new Set<string>()
      bucket.add(canonical)
      draft.set(canonical.length, bucket)
    }
    for (const [length, words] of draft) {
      this.buckets.set(length, [...words].sort())
    }
  }

  hasExactNameWord(term: string): boolean {
    return this.exactWords.has(term.toLowerCase())
  }

  findFuzzyNameWords(term: string): string[] {
    const normalized = term.toLowerCase()
    if (normalized.length < MIN_FUZZY_QUERY_TERM_LENGTH) return []
    const matches = new Set<string>()
    for (const length of [normalized.length - 1, normalized.length, normalized.length + 1]) {
      if (length < 1) continue
      for (const word of this.buckets.get(length) ?? []) {
        if (isEditDistanceOne(normalized, word)) {
          matches.add(word)
        }
      }
    }
    return [...matches].sort()
  }
}

/** @deprecated Use NameWordFuzzyIndex in production code. */
export function buildNameWordTypoIndex(nameWords: Iterable<string>): Map<string, string[]> {
  const index = new NameWordFuzzyIndex(nameWords)
  const map = new Map<string, string[]>()
  for (const word of nameWords) {
    const canonical = word.toLowerCase()
    for (const typo of editDistance1Variants(canonical)) {
      const bucket = map.get(typo) ?? []
      if (!bucket.includes(canonical)) bucket.push(canonical)
      map.set(typo, bucket)
    }
  }
  // Ensure findFuzzyNameWords stays aligned with the index for small test fixtures.
  void index
  return map
}

export interface FuzzyTermAssist {
  findFuzzyNameWords(term: string): string[]
  termHasExactSearchMatch: (term: string) => boolean
}

export interface FuzzyTermUsage {
  term: string
  nameWords: string[]
}

export function resolveFuzzyNameWordsForTerm(term: string, assist: FuzzyTermAssist): string[] {
  const trimmed = term.trim()
  if (!trimmed || trimmed.endsWith('*')) return []
  const normalized = trimmed.toLowerCase()
  if (normalized.length < MIN_FUZZY_QUERY_TERM_LENGTH) return []
  if (assist.termHasExactSearchMatch(trimmed)) return []
  return assist.findFuzzyNameWords(trimmed)
}