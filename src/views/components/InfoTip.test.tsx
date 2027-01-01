/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test, vi } from 'vitest'
import { InfoTip } from './InfoTip.tsx'

describe('InfoTip', () => {
  test('opens beside anchor on hover and focus, and respects above placement', () => {
    const { rerender } = render(
      <InfoTip tip="Bonus detail" isolatePointer>
        <button type="button">Anchor</button>
      </InfoTip>,
    )
    const anchor = screen.getByRole('button', { name: 'Anchor' })
    fireEvent.pointerEnter(anchor)
    expect(screen.getByRole('tooltip')).toHaveTextContent('Bonus detail')

    fireEvent.pointerLeave(anchor)
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.focus(anchor)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.blur(anchor)

    rerender(
      <InfoTip tip="Above" placement="above">
        <button type="button">Anchor</button>
      </InfoTip>,
    )
    fireEvent.focus(screen.getByRole('button', { name: 'Anchor' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Above')

    window.dispatchEvent(new Event('resize'))
    window.dispatchEvent(new Event('scroll'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Above')
  })
})