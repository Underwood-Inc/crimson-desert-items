/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { DetailTooltipHost, useDetailTooltip } from '../views/tooltip/DetailTooltipHost.tsx'

function Trigger({ id, label }: { id: string; label: string }) {
  const tooltip = useDetailTooltip()
  return (
    <button
      type="button"
      data-detail-trigger=""
      onPointerEnter={(event) => tooltip.showFromPointer(id, event.currentTarget)}
      onPointerLeave={() => tooltip.hideFromPointer()}
      onFocus={(event) => tooltip.showFromFocus(id, event.currentTarget)}
      onBlur={() => tooltip.hideFromFocus()}
    >
      {label}
    </button>
  )
}

function PinTrigger({ id, label }: { id: string; label: string }) {
  const tooltip = useDetailTooltip()
  return (
    <button
      type="button"
      onClick={(event) => tooltip.togglePinned(id, event.currentTarget)}
    >
      {label}
    </button>
  )
}

const PIN_LIMIT = 'Three items are already pinned. Unpin one before pinning another.'

function renderHost(extra?: { maxPins?: number }) {
  return render(
    <DetailTooltipHost
      loadDetail={(id) => ({ name: id })}
      renderDetail={(detail) => <p>{detail.name}</p>}
      loadingText="Loading"
      pinLabel="Pin tooltip"
      unpinLabel="Unpin tooltip"
      dragLabel="Drag"
      compareLabel="Compare"
      exitCompareLabel="Exit compare"
      maxPins={extra?.maxPins}
      pinLimitText={extra?.maxPins != null ? PIN_LIMIT : undefined}
    >
      <Trigger id="sword" label="Sword" />
      <Trigger id="axe" label="Axe" />
    </DetailTooltipHost>,
  )
}

function renderPinLimitHost() {
  return render(
    <DetailTooltipHost
      loadDetail={(id) => ({ name: id })}
      renderDetail={(detail) => <p>{detail.name}</p>}
      loadingText="Loading"
      pinLabel="Pin tooltip"
      unpinLabel="Unpin tooltip"
      dragLabel="Drag"
      compareLabel="Compare"
      exitCompareLabel="Exit compare"
      maxPins={3}
      pinLimitText={PIN_LIMIT}
    >
      <PinTrigger id="one" label="Pin one" />
      <PinTrigger id="two" label="Pin two" />
      <PinTrigger id="three" label="Pin three" />
      <PinTrigger id="four" label="Pin four" />
    </DetailTooltipHost>,
  )
}

function tooltipPanel() {
  return screen.getByRole('tooltip')
}

function panelPosition(panel: HTMLElement) {
  return { top: panel.style.top, left: panel.style.left }
}

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('DetailTooltipHost pin limit notice', () => {
  test('clears the limit notice after unpinning from a pinned panel and allows another pin', async () => {
    vi.useFakeTimers()
    renderPinLimitHost()

    fireEvent.click(screen.getByRole('button', { name: 'Pin one' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pin two' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pin three' }))
    fireEvent.click(screen.getByRole('button', { name: 'Pin four' }))

    expect(screen.getByRole('status')).toHaveTextContent(PIN_LIMIT)

    const unpinButtons = screen.getAllByRole('button', { name: 'Unpin tooltip' })
    fireEvent.click(unpinButtons[0]!)
    expect(screen.queryByRole('status')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Pin four' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(screen.getAllByRole('button', { name: 'Unpin tooltip' })).toHaveLength(3)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(screen.queryByRole('status')).toBeNull()
  })
})

describe('DetailTooltipHost pinned instances', () => {
  test('opens at most one pinned tooltip per item id', () => {
    render(
      <DetailTooltipHost
        loadDetail={(id) => ({ name: id })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
      >
        <PinTrigger id="sword" label="Pin sword" />
      </DetailTooltipHost>,
    )
    const trigger = screen.getByRole('button', { name: 'Pin sword' })
    fireEvent.click(trigger)
    fireEvent.click(trigger)
    fireEvent.click(trigger)
    expect(screen.getAllByRole('button', { name: 'Unpin tooltip' })).toHaveLength(1)
  })
})

describe('DetailTooltipHost item details navigation', () => {
  test('dismisses hover when activeDetailItemId is set', () => {
    const { rerender } = render(
      <DetailTooltipHost
        loadDetail={(id) => ({ name: id })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
        activeDetailItemId={null}
      >
        <Trigger id="sword" label="Sword" />
      </DetailTooltipHost>,
    )
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Sword' }))
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    rerender(
      <DetailTooltipHost
        loadDetail={(id) => ({ name: id })}
        renderDetail={(detail) => <p>{detail.name}</p>}
        loadingText="Loading"
        pinLabel="Pin tooltip"
        unpinLabel="Unpin tooltip"
        dragLabel="Drag"
        compareLabel="Compare"
        exitCompareLabel="Exit compare"
        activeDetailItemId="sword"
      >
        <Trigger id="sword" label="Sword" />
      </DetailTooltipHost>,
    )
    expect(screen.queryByRole('tooltip')).toBeNull()
  })
})

describe('DetailTooltipHost Alt freeze', () => {
  test('shows the tooltip from hover and does not show it from Alt alone', () => {
    renderHost()
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    expect(screen.queryByRole('tooltip')).toBeNull()

    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Sword' }))
    expect(tooltipPanel()).toHaveTextContent('sword')
    expect(screen.getByRole('button', { name: 'Pin tooltip' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('follows the cursor until Alt is held, then stays still and visible', async () => {
    vi.useFakeTimers()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Sword' })
    fireEvent.pointerEnter(trigger)
    const panel = tooltipPanel()
    const start = panelPosition(panel)

    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 240, clientY: 180 })
      await vi.runAllTimersAsync()
    })
    const followed = panelPosition(panel)
    expect(followed).not.toEqual(start)

    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    const frozen = panelPosition(panel)
    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 420, clientY: 320, altKey: true })
      await vi.runAllTimersAsync()
    })
    expect(panelPosition(panel)).toEqual(frozen)

    fireEvent.pointerLeave(trigger)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.getByRole('tooltip')).toHaveTextContent('sword')
    expect(screen.getByRole('button', { name: 'Pin tooltip' })).toBeInTheDocument()
  })

  test('returns to follow and hide after Alt is released, and does not pin on Alt', async () => {
    vi.useFakeTimers()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Sword' })
    fireEvent.pointerEnter(trigger)
    const panel = tooltipPanel()

    fireEvent.keyDown(window, { key: 'Alt', code: 'AltRight' })
    const frozen = panelPosition(panel)
    fireEvent.pointerLeave(trigger)
    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 80, clientY: 60, altKey: true })
      await vi.runAllTimersAsync()
    })
    expect(panelPosition(panel)).toEqual(frozen)
    expect(screen.getByRole('tooltip')).toBeInTheDocument()

    fireEvent.keyUp(window, { key: 'Alt', code: 'AltRight' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('follows the cursor again after Alt is released while the item is still hovered', async () => {
    vi.useFakeTimers()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Sword' })
    fireEvent.pointerEnter(trigger)
    const panel = tooltipPanel()

    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    const frozen = panelPosition(panel)
    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 180, clientY: 140, altKey: true })
      await vi.runAllTimersAsync()
    })
    expect(panelPosition(panel)).toEqual(frozen)

    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })
    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 360, clientY: 260 })
      await vi.runAllTimersAsync()
    })
    expect(panelPosition(panel)).not.toEqual(frozen)
    expect(screen.getByRole('tooltip')).toHaveTextContent('sword')
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('keeps the shown tooltip when Alt is held and the pointer crosses another item', async () => {
    vi.useFakeTimers()
    renderHost()
    const sword = screen.getByRole('button', { name: 'Sword' })
    const axe = screen.getByRole('button', { name: 'Axe' })
    fireEvent.pointerEnter(sword)
    const panel = tooltipPanel()
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    const frozen = panelPosition(panel)

    fireEvent.pointerLeave(sword)
    fireEvent.pointerEnter(axe)
    await act(async () => {
      fireEvent.pointerMove(window, { clientX: 420, clientY: 320, altKey: true })
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.getByRole('tooltip')).toHaveTextContent('sword')
    expect(panelPosition(screen.getByRole('tooltip'))).toEqual(frozen)
    expect(screen.queryByRole('button', { name: 'Unpin tooltip' })).toBeNull()
  })

  test('pins only from the pin button, including while Alt is held', async () => {
    vi.useFakeTimers()
    renderHost()
    const trigger = screen.getByRole('button', { name: 'Sword' })
    fireEvent.pointerEnter(trigger)
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    fireEvent.pointerLeave(trigger)
    fireEvent.click(screen.getByRole('button', { name: 'Pin tooltip' }))
    expect(screen.getByRole('button', { name: 'Unpin tooltip' })).toBeInTheDocument()

    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400)
    })
    expect(screen.getByRole('tooltip')).toHaveTextContent('sword')
    expect(screen.getByRole('button', { name: 'Unpin tooltip' })).toBeInTheDocument()
  })
})
