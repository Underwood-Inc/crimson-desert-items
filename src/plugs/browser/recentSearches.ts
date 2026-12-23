const STORAGE_KEY = 'crimson-desert-items.recent-searches'
const MAX_RECENT = 12

function readStorage(): string[] {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
  } catch {
    return []
  }
}

function writeStorage(values: string[]): string[] {
  const next = values.slice(0, MAX_RECENT)
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Static hosting can block storage; the in-memory caller still gets the list.
  }
  return next
}

export function readRecentSearches(): string[] {
  return readStorage()
}

export function rememberSearch(query: string): string[] {
  const trimmed = query.trim()
  if (!trimmed) return readStorage()
  const current = readStorage().filter(
    (entry) => entry.toLowerCase() !== trimmed.toLowerCase(),
  )
  return writeStorage([trimmed, ...current])
}

export function removeRecentSearch(query: string): string[] {
  return writeStorage(readStorage().filter((entry) => entry !== query))
}

export function clearRecentSearches(): string[] {
  return writeStorage([])
}
