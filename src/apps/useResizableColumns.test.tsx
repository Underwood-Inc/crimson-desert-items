/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useResizableColumns } from '../views/hooks/useResizableColumns.ts'
import { ColumnResizeHandle } from '../views/components/ColumnResizeHandle.tsx'
import type { ColumnResizeSpec } from '../molecules/ui/columnResize.ts'

const specs: ColumnResizeSpec[] = [
  { id: 'name', label: 'Name', defaultWidthPx: 180, minWidthPx: 80, maxWidthPx: 400 },
]

function Probe() {
  const { columnWidths, resizeHandleProps } = useResizableColumns({
    tableId: 'test-table',
    layoutKey: 'unit',
    columns: specs,
    leadingFixedPx: 52,
    gapPx: 8,
    horizontalPaddingPx: 0,
  })
  const handle = resizeHandleProps(0)
  return (
    <div>
      <span data-testid="width">{columnWidths[0]}</span>
      <ColumnResizeHandle {...handle} columnLabel={handle.columnLabel} />
    </div>
  )
}

describe('useResizableColumns', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
    document.body.classList.remove('is-column-resizing')
  })

  test('exposes accessible resize separator', () => {
    render(<Probe />)
    expect(screen.getByRole('separator', { name: 'Resize Name column' })).toBeTruthy()
  })

  test('keyboard arrow keys adjust width', () => {
    render(<Probe />)
    const handle = screen.getByRole('separator', { name: 'Resize Name column' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(screen.getByTestId('width').textContent).toBe('196')
    fireEvent.keyDown(handle, { key: 'ArrowLeft' })
    expect(screen.getByTestId('width').textContent).toBe('180')
  })

  test('double-click resets to default width', () => {
    render(<Probe />)
    const handle = screen.getByRole('separator', { name: 'Resize Name column' })
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    fireEvent.doubleClick(handle)
    expect(screen.getByTestId('width').textContent).toBe('180')
  })

  test('pointer down on handle does not bubble (sort safety)', () => {
    const parentClick = vi.fn()
    render(
      <div onClick={parentClick}>
        <Probe />
      </div>,
    )
    const handle = screen.getByRole('separator', { name: 'Resize Name column' })
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 })
    expect(parentClick).not.toHaveBeenCalled()
    document.body.classList.add('is-column-resizing')
    fireEvent.pointerUp(handle, { pointerId: 1 })
    document.body.classList.remove('is-column-resizing')
  })
})