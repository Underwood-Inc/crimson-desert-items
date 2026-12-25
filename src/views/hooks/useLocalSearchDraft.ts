import { useCallback, useEffect, useRef, useState } from 'react'

export const DEFAULT_SEARCH_DEBOUNCE_MS = 300

export function useLocalSearchDraft(
  committedValue: string,
  onDebouncedChange: (value: string) => void,
  delayMs: number,
  syncToken = 0,
): [
  draft: string,
  setDraftValue: (value: string, options?: { immediate?: boolean }) => void,
] {
  const [draft, setDraft] = useState(committedValue)
  const draftRef = useRef(draft)
  const committedRef = useRef(committedValue)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncTokenRef = useRef(syncToken)

  useEffect(() => {
    if (syncToken !== syncTokenRef.current) {
      syncTokenRef.current = syncToken
      committedRef.current = committedValue
      draftRef.current = committedValue
      setDraft(committedValue)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      return
    }
    if (committedValue === committedRef.current) return
    committedRef.current = committedValue
    if (committedValue !== draftRef.current) {
      draftRef.current = committedValue
      setDraft(committedValue)
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [committedValue, syncToken])

  const scheduleCommit = useCallback(
    (value: string) => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        committedRef.current = value
        onDebouncedChange(value)
      }, delayMs)
    },
    [delayMs, onDebouncedChange],
  )

  const setDraftValue = useCallback(
    (value: string, options?: { immediate?: boolean }) => {
      draftRef.current = value
      setDraft(value)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (options?.immediate || value === '') {
        committedRef.current = value
        onDebouncedChange(value)
        return
      }
      scheduleCommit(value)
    },
    [onDebouncedChange, scheduleCommit],
  )

  useEffect(
    () => () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
      }
    },
    [],
  )

  return [draft, setDraftValue]
}