import { useCallback, useEffect, useRef, useState } from 'react'

export const DEFAULT_SEARCH_DEBOUNCE_MS = 300

export function useLocalSearchDraft(
  committedValue: string,
  onDebouncedChange: (value: string) => void,
  delayMs: number,
  syncToken = 0,
): [
  draft: string,
  setDraftValue: (value: string, options?: { immediate?: boolean; paintOnly?: boolean }) => void,
] {
  const [draft, setDraft] = useState(committedValue)
  const draftRef = useRef(draft)
  const committedRef = useRef(committedValue)
  const lastSentToParentRef = useRef(committedValue)
  const awaitingParentAckRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const syncTokenRef = useRef(syncToken)

  const pushToParent = useCallback(
    (value: string) => {
      lastSentToParentRef.current = value
      committedRef.current = value
      awaitingParentAckRef.current = true
      onDebouncedChange(value)
    },
    [onDebouncedChange],
  )

  useEffect(() => {
    if (syncToken !== syncTokenRef.current) {
      syncTokenRef.current = syncToken
      committedRef.current = committedValue
      lastSentToParentRef.current = committedValue
      awaitingParentAckRef.current = false
      draftRef.current = committedValue
      setDraft(committedValue)
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      return
    }

    if (committedValue === lastSentToParentRef.current) {
      awaitingParentAckRef.current = false
    }

    if (committedValue === committedRef.current) return

    if (timerRef.current !== null) return

    if (awaitingParentAckRef.current && committedValue !== lastSentToParentRef.current) {
      return
    }

    committedRef.current = committedValue
    lastSentToParentRef.current = committedValue
    awaitingParentAckRef.current = false
    if (committedValue !== draftRef.current) {
      draftRef.current = committedValue
      setDraft(committedValue)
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
        pushToParent(value)
      }, delayMs)
    },
    [delayMs, pushToParent],
  )

  const setDraftValue = useCallback(
    (value: string, options?: { immediate?: boolean; paintOnly?: boolean }) => {
      draftRef.current = value
      setDraft(value)
      if (options?.paintOnly) return
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (options?.immediate || value === '') {
        pushToParent(value)
        return
      }
      scheduleCommit(value)
    },
    [pushToParent, scheduleCommit],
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