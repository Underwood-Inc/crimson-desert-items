/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { IconImage } from './IconImage.tsx'

describe('IconImage', () => {
  test('shows placeholder until load and renders fallback on error', () => {
    const { container, unmount } = render(<IconImage src="/icons/test.webp" alt="Sword" />)
    const shell = container.firstElementChild as HTMLElement
    expect(shell.className).toMatch(/is-loading/)
    fireEvent.load(container.querySelector('img')!)
    expect(shell.className).toMatch(/is-loaded/)
    unmount()

    render(<IconImage src="/missing.webp" fallback={<span>Fallback node</span>} />)
    fireEvent.error(document.querySelector('img')!)
    expect(screen.getByText('Fallback node')).toBeInTheDocument()
  })

  test('uses alt text when the image fails without a fallback node', () => {
    render(<IconImage src="/missing-2.webp" alt="Ore icon" loading="eager" />)
    fireEvent.error(document.querySelector('img')!)
    expect(screen.getByText('Ore icon')).toBeInTheDocument()
  })
})