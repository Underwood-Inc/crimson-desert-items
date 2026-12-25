/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DetailTooltipHost, useDetailTooltip } from '../views/tooltip/DetailTooltipHost.tsx'
import { TableRow } from '../views/components/TableRow.tsx'

function RowHarness({
  onOpen,
  onPin,
}: {
  onOpen: (id: string) => void
  onPin: () => void
}) {
  const tooltip = useDetailTooltip()
  return (
    <TableRow
      active={false}
      imageUrl={null}
      imageFallback="?"
      pinLabel="Pin floating card"
      cells={[{ key: 'name', text: 'Sorcerer’s Staff', className: 'item-name' }]}
      onPointerEnter={(element) => tooltip.showFromPointer('sorcerers-staff', element)}
      onPointerLeave={() => tooltip.hideFromPointer()}
      onFocus={(element) => tooltip.showFromFocus('sorcerers-staff', element)}
      onBlur={() => tooltip.hideFromFocus()}
      onOpen={() => {
        if (tooltip.openItemDetails) tooltip.openItemDetails('sorcerers-staff')
        else onOpen('sorcerers-staff')
      }}
      onPin={() => {
        onPin()
        tooltip.togglePinned('sorcerers-staff', document.body)
      }}
    />
  )
}

afterEach(() => {
  cleanup()
})

describe('item details navigation interactions', () => {
  test('row click clears hover tooltip when opening details', () => {
    const open = vi.fn()
    render(
      <DetailTooltipHost
        loadDetail={() => ({ name: 'Sorcerer’s Staff' })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
        onOpenItemDetails={open}
      >
        <RowHarness onOpen={open} onPin={() => undefined} />
      </DetailTooltipHost>,
    )
    const row = screen.getByRole('button', { name: /Sorcerer’s Staff/ })
    fireEvent.mouseEnter(row)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()
    fireEvent.click(row)
    expect(open).toHaveBeenCalledWith('sorcerers-staff')
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('row click opens details without pinning', () => {
    const open = vi.fn()
    const pin = vi.fn()
    render(
      <DetailTooltipHost
        loadDetail={() => ({ name: 'Sorcerer’s Staff' })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
      >
        <RowHarness onOpen={open} onPin={pin} />
      </DetailTooltipHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: /Sorcerer’s Staff/ }))
    expect(open).toHaveBeenCalledTimes(1)
    expect(pin).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('explicit pin button pins without opening details', () => {
    const open = vi.fn()
    const pin = vi.fn()
    render(
      <DetailTooltipHost
        loadDetail={() => ({ name: 'Sorcerer’s Staff' })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
      >
        <RowHarness onOpen={open} onPin={pin} />
      </DetailTooltipHost>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Pin floating card' }))
    expect(pin).toHaveBeenCalledTimes(1)
    expect(open).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Unpin tooltip' })).toBeInTheDocument()
  })
})