/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { useDebouncedState } from '../views/hooks/useDebouncedState.ts'

describe('useDebouncedState', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('commits draft after the debounce window', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useDebouncedState('', 300))
    act(() => {
      result.current[2]('magic')
    })
    expect(result.current[0]).toBe('magic')
    expect(result.current[1]).toBe('')
    act(() => {
      vi.advanceTimersByTime(299)
    })
    expect(result.current[1]).toBe('')
    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(result.current[1]).toBe('magic')
  })

  test('immediate option skips debounce', () => {
    vi.useFakeTimers()
    const { result } = renderHook(() => useDebouncedState('', 300))
    act(() => {
      result.current[2]('shield', { immediate: true })
    })
    expect(result.current[0]).toBe('shield')
    expect(result.current[1]).toBe('shield')
  })
})