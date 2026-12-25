/** @vitest-environment jsdom */
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { TRANSIENT_NOTICE_MS, useTransientNotice } from '../molecules/ui/useTransientNotice.ts'

afterEach(() => {
  vi.useRealTimers()
})

describe('useTransientNotice', () => {
  test('auto-dismisses after the default duration', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useTransientNotice())

    act(() => {
      result.current.show('Hello')
    })
    expect(result.current.message).toBe('Hello')

    act(() => {
      vi.advanceTimersByTime(TRANSIENT_NOTICE_MS - 1)
    })
    expect(result.current.message).toBe('Hello')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.message).toBeNull()
  })

  test('resets the dismiss timer when a new message is shown', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useTransientNotice())

    act(() => {
      result.current.show('First')
    })
    act(() => {
      vi.advanceTimersByTime(2000)
    })
    act(() => {
      result.current.show('Second')
    })
    act(() => {
      vi.advanceTimersByTime(TRANSIENT_NOTICE_MS - 1)
    })
    expect(result.current.message).toBe('Second')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current.message).toBeNull()
  })

  test('dismiss clears immediately and cancels pending timeout', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useTransientNotice())

    act(() => {
      result.current.show('Notice')
    })
    act(() => {
      vi.advanceTimersByTime(1000)
    })
    act(() => {
      result.current.dismiss()
    })
    expect(result.current.message).toBeNull()

    act(() => {
      vi.advanceTimersByTime(TRANSIENT_NOTICE_MS)
    })
    expect(result.current.message).toBeNull()
  })
})