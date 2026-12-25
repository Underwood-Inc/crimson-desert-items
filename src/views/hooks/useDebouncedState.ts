import { useCallback, useEffect, useRef, useState } from 'react'

export { DEFAULT_SEARCH_DEBOUNCE_MS } from './useLocalSearchDraft.ts'

import { DEFAULT_SEARCH_DEBOUNCE_MS } from './useLocalSearchDraft.ts'

/** @deprecated Prefer local draft inside SearchField; kept for unit tests of debounce timing. */
export function useDebouncedState(
  initial: string,
  delayMs: number = DEFAULT_SEARCH_DEBOUNCE_MS,
): [
  draft: string,
  committed: string,
  setValue: (value: string, options?: { immediate?: boolean }) => void,
] {
  const [draft, setDraft] = useState(initial)
  const [committed, setCommitted] = useState(initial)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const setValue = useCallback(
    (value: string, options?: { immediate?: boolean }) => {
      setDraft(value)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (options?.immediate) {
        setCommitted(value)
        return
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        setCommitted(value)
      }, delayMs)
    },
    [delayMs],
  )

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    },
    [],
  )

  return [draft, committed, setValue]
}