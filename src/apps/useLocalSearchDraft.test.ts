/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  useLocalSearchDraft,
} from '../views/hooks/useLocalSearchDraft.ts'

describe('useLocalSearchDraft', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  test('debounces commits to parent', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result } = renderHook(
      ({ committed }) => useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
      { initialProps: { committed: '' } },
    )

    act(() => {
      result.current[1]('magic')
    })
    expect(result.current[0]).toBe('magic')
    expect(onDebounced).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS - 1)
    })
    expect(onDebounced).not.toHaveBeenCalled()

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(onDebounced).toHaveBeenCalledWith('magic')
  })

  test('syncs draft when committed value changes externally while idle', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed }) => useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
      { initialProps: { committed: 'alpha' } },
    )

    expect(result.current[0]).toBe('alpha')
    rerender({ committed: 'beta' })
    expect(result.current[0]).toBe('beta')
  })

  test('ignores stale parent after debounce when user backspaces before transition applies', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed }) => useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
      { initialProps: { committed: 'shield' } },
    )

    act(() => {
      result.current[1]('sh')
    })
    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS)
    })
    expect(onDebounced).toHaveBeenCalledWith('sh')

    act(() => {
      result.current[1]('s')
    })
    expect(result.current[0]).toBe('s')

    rerender({ committed: 'shield' })
    expect(result.current[0]).toBe('s')
  })

  test('sync token resets draft while committed stays empty', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed, syncToken }) =>
        useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS, syncToken),
      { initialProps: { committed: '', syncToken: 0 } },
    )

    act(() => {
      result.current[1]('typing')
    })
    expect(result.current[0]).toBe('typing')

    rerender({ committed: '', syncToken: 1 })
    expect(result.current[0]).toBe('')
  })

  test('does not rubber-band when parent re-renders with stale committed search after debounce', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed }) => useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
      { initialProps: { committed: 'shield' } },
    )

    act(() => {
      result.current[1]('sh')
    })
    expect(result.current[0]).toBe('sh')

    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS)
    })
    expect(onDebounced).toHaveBeenCalledWith('sh')

    rerender({ committed: 'shield' })
    expect(result.current[0]).toBe('sh')

    rerender({ committed: 'sh' })
    expect(result.current[0]).toBe('sh')
  })

  test('rapid typing then backspacing keeps the shortest draft', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result, rerender } = renderHook(
      ({ committed }) => useLocalSearchDraft(committed, onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
      { initialProps: { committed: '' } },
    )

    act(() => {
      result.current[1]('shield')
    })
    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS)
    })
    rerender({ committed: 'shield' })
    expect(result.current[0]).toBe('shield')

    act(() => {
      result.current[1]('shie')
    })
    act(() => {
      result.current[1]('shi')
    })
    act(() => {
      result.current[1]('sh')
    })
    expect(result.current[0]).toBe('sh')

    rerender({ committed: 'shield' })
    expect(result.current[0]).toBe('sh')

    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS)
    })
    expect(onDebounced).toHaveBeenLastCalledWith('sh')
    rerender({ committed: 'sh' })
    expect(result.current[0]).toBe('sh')
  })

  test('paint-only updates do not schedule commits', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result } = renderHook(() =>
      useLocalSearchDraft('hello', onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS),
    )

    act(() => {
      result.current[1]('hello世', { paintOnly: true })
    })
    expect(result.current[0]).toBe('hello世')
    act(() => {
      vi.advanceTimersByTime(DEFAULT_SEARCH_DEBOUNCE_MS + 50)
    })
    expect(onDebounced).not.toHaveBeenCalled()
  })

  test('immediate option and empty string skip debounce', () => {
    vi.useFakeTimers()
    const onDebounced = vi.fn()
    const { result } = renderHook(() => useLocalSearchDraft('', onDebounced, DEFAULT_SEARCH_DEBOUNCE_MS))

    act(() => {
      result.current[1]('shield', { immediate: true })
    })
    expect(onDebounced).toHaveBeenCalledWith('shield')

    onDebounced.mockClear()
    act(() => {
      result.current[1]('x')
    })
    expect(onDebounced).not.toHaveBeenCalled()
    act(() => {
      result.current[1]('')
    })
    expect(onDebounced).toHaveBeenCalledWith('')
  })
})