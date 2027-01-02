/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { TransientNotice } from './TransientNotice.tsx'

describe('TransientNotice', () => {
  test('dismisses from the panel, button, and keyboard', () => {
    const onDismiss = vi.fn()
    const { rerender } = render(<TransientNotice message={null} onDismiss={onDismiss} />)
    expect(screen.queryByTestId('transient-notice')).toBeNull()

    rerender(<TransientNotice message="Pin limit reached" onDismiss={onDismiss} dismissLabel="Close notice" />)
    const notice = screen.getByTestId('transient-notice')
    fireEvent.click(notice)
    expect(onDismiss).toHaveBeenCalledTimes(1)

    onDismiss.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Close notice' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)

    onDismiss.mockClear()
    fireEvent.keyDown(notice, { key: 'Enter' })
    fireEvent.keyDown(notice, { key: ' ' })
    expect(onDismiss).toHaveBeenCalledTimes(2)
  })
})