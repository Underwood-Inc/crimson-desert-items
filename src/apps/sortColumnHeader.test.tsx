/** @vitest-environment jsdom */
import { describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach } from 'vitest'
import userEvent from '@testing-library/user-event'
import { SortColumnHeader } from '../views/components/SortColumnHeader.tsx'
import sortStyles from '../views/components/SortColumnHeader.module.scss'
import { byModuleClass } from '../plugs/cssModuleTest.ts'

describe('SortColumnHeader', () => {
  afterEach(() => cleanup())
  test('shows descending indicator when active', () => {
    const { container } = render(
      <SortColumnHeader
        label="Profit"
        sortKey="profit"
        activeKey="profit"
        direction="desc"
        onSort={() => {}}
      />,
    )
    expect(byModuleClass(container, sortStyles, 'sort-indicator')?.textContent).toBe('▼')
    expect(screen.getByRole('button', { name: /profit/i })).toHaveAttribute('aria-sort', 'descending')
  })

  test('hides indicator when another column is active', () => {
    const { container } = render(
      <SortColumnHeader
        label="Profit"
        sortKey="profit"
        activeKey="name"
        direction="asc"
        onSort={() => {}}
      />,
    )
    expect(byModuleClass(container, sortStyles, 'sort-indicator')?.textContent).toBe('')
    expect(screen.getByRole('button', { name: /profit/i })).toHaveAttribute('aria-sort', 'none')
  })

  test('calls onSort when clicked', async () => {
    const user = userEvent.setup()
    const onSort = vi.fn()
    render(
      <SortColumnHeader
        label="Profit"
        sortKey="profit"
        activeKey="profit"
        direction="desc"
        onSort={onSort}
      />,
    )
    await user.click(screen.getByRole('button', { name: /profit/i }))
    expect(onSort).toHaveBeenCalledWith('profit')
  })
})