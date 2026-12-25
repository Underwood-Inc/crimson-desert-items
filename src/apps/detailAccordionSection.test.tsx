/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, test } from 'vitest'
import { DetailAccordionSection } from '../views/components/DetailAccordionSection.tsx'

afterEach(() => {
  cleanup()
})

describe('DetailAccordionSection', () => {
  test('toggles panel visibility with accessible button state', async () => {
    const user = userEvent.setup()
    render(
      <DetailAccordionSection title="Acquisition" badge="4" defaultExpanded={false} resetKey="iron-ore">
        <p>Vendor line</p>
      </DetailAccordionSection>,
    )
    const trigger = screen.getByRole('button', { name: /Acquisition/i })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    const panel = screen.getByText('Vendor line', { selector: 'p' })
    expect(panel).not.toBeVisible()

    await user.click(trigger)
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Vendor line')).toBeVisible()

    await user.keyboard('{Enter}')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  test('resets to defaultExpanded when resetKey changes', () => {
    const { rerender } = render(
      <DetailAccordionSection title="Locations" defaultExpanded={false} resetKey="a">
        <p>Alpha</p>
      </DetailAccordionSection>,
    )
    const trigger = screen.getByRole('button', { name: 'Locations' })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')

    rerender(
      <DetailAccordionSection title="Locations" defaultExpanded={true} resetKey="b">
        <p>Beta</p>
      </DetailAccordionSection>,
    )
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
  })
})