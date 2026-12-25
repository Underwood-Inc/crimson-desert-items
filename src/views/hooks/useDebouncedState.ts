import { useCallback, useEffect, useRef, useState } from 'react'

export const DEFAULT_SEARCH_DEBOUNCE_MS = 180

export function useDebouncedState(
  initial: string,
  delayMs: number,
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