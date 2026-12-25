import { useCallback, useEffect, useRef, useState } from 'react'

/** Default auto-dismiss duration for bottom status toasts. */
export const TRANSIENT_NOTICE_MS = 4000

export interface TransientNoticeController {
  message: string | null
  show: (text: string) => void
  dismiss: () => void
}

export function useTransientNotice(durationMs = TRANSIENT_NOTICE_MS): TransientNoticeController {
  const [message, setMessage] = useState<string | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const dismiss = useCallback(() => {
    if (timerRef.current != null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    setMessage(null)
  }, [])

  const show = useCallback(
    (text: string) => {
      if (timerRef.current != null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      setMessage(text)
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        setMessage(null)
      }, durationMs)
    },
    [durationMs],
  )

  useEffect(() => {
    return () => {
      if (timerRef.current != null) {
        clearTimeout(timerRef.current)
      }
    }
  }, [])

  return { message, show, dismiss }
}