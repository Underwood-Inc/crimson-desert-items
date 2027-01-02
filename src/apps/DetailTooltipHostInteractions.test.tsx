/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { DetailTooltipHost, useDetailTooltip } from '../views/tooltip/DetailTooltipHost.tsx'

type HostProps = ComponentProps<typeof DetailTooltipHost<{ name: string }>>

const rect = (left: number, top: number, width: number, height: number) =>
  ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top }) as DOMRect

const TRIGGER_RECT = rect(100, 300, 50, 20)
let panelRect = rect(300, 100, 200, 150)

function Triggers({ ids }: { ids: string[] }) {
  const tooltip = useDetailTooltip()
  return (
    <>
      {ids.map((id) => (
        <div key={id}>
          <button
            type="button"
            onPointerEnter={(event) => tooltip.showFromPointer(id, event.currentTarget)}
            onPointerLeave={() => tooltip.hideFromPointer()}
            onFocus={(event) => tooltip.showFromFocus(id, event.currentTarget)}
            onBlur={() => tooltip.hideFromFocus()}
          >
            {id}
          </button>
          <button type="button" onClick={(event) => tooltip.togglePinned(id, event.currentTarget)}>
            toggle {id}
          </button>
        </div>
      ))}
      <output data-testid="state">
        {tooltip.activeId ?? '-'}|{tooltip.pinnedIds.join(',')}
      </output>
    </>
  )
}

function host(props: Partial<HostProps> = {}) {
  return (
    <DetailTooltipHost<{ name: string }>
      loadDetail={(id) => (id === 'ghost' ? null : { name: `detail ${id}` })}
      renderDetail={(detail) => <p>{detail.name}</p>}
      loadingText="Loading"
      pinLabel="Pin"
      unpinLabel="Unpin"
      dragLabel="Drag"
      compareLabel="Compare"
      exitCompareLabel="Exit compare"
      {...props}
    >
      <Triggers ids={['sword', 'axe', 'ghost']} />
    </DetailTooltipHost>
  )
}

const button = (name: string) => screen.getByRole('button', { name })
const tooltips = () => screen.queryAllByRole('tooltip')
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
const move = (clientX: number, clientY: number, altKey = false) =>
  act(async () => {
    fireEvent.mouseMove(window, { clientX, clientY, altKey })
    await vi.advanceTimersByTimeAsync(20)
  })

beforeEach(() => {
  vi.useFakeTimers()
  panelRect = rect(300, 100, 200, 150)
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.getAttribute('role') === 'tooltip') return panelRect
    if (this.tagName === 'BUTTON') return TRIGGER_RECT
    return rect(0, 0, 0, 0)
  })
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('tooltip pointer travel', () => {
  test.each([
    ['from the right', rect(20, 100, 60, 150), { x: 125, y: 175 }, { x: 100, y: 170 }],
    ['from the left', rect(300, 100, 200, 150), { x: 125, y: 175 }, { x: 200, y: 170 }],
    ['from below', rect(50, 20, 200, 100), { x: 150, y: 310 }, { x: 150, y: 200 }],
    ['from above', rect(50, 500, 200, 100), { x: 150, y: 310 }, { x: 150, y: 400 }],
  ])('keeps the tooltip while the pointer heads toward it %s', async (_label, tip, exit, midway) => {
    panelRect = tip
    render(host())
    fireEvent.pointerEnter(button('sword'))
    await move(exit.x, exit.y)
    fireEvent.pointerLeave(button('sword'))
    await move(midway.x, midway.y)
    await advance(400)
    expect(tooltips()).toHaveLength(1)
  })

  test('hides when the pointer leaves away from the tooltip or exits from inside it', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    await move(400, 150)
    fireEvent.pointerLeave(button('sword'))
    await move(900, 700)
    await advance(400)
    expect(tooltips()).toHaveLength(0)
  })

  test('delays switching items and abandons the switch when heading to the tooltip', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    await move(125, 175)
    fireEvent.pointerLeave(button('sword'))
    fireEvent.pointerEnter(button('axe'))
    await move(200, 170)
    await advance(200)
    expect(tooltips()[0]).toHaveTextContent('detail sword')

    fireEvent.pointerLeave(button('axe'))
    await advance(400)
    expect(tooltips()).toHaveLength(1)
  })

  test('switches to the next item once the pointer settles elsewhere', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.pointerEnter(button('axe'))
    await advance(200)
    expect(tooltips()[0]).toHaveTextContent('detail axe')
  })

  test('drops a pending switch when the trigger is left before the tooltip has a size', async () => {
    panelRect = rect(0, 0, 0, 0)
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.pointerEnter(button('axe'))
    fireEvent.pointerLeave(button('axe'))
    await advance(400)
    expect(tooltips()).toHaveLength(0)
  })
})

describe('tooltip keyboard and focus', () => {
  test('opens on focus, closes on blur, and Escape clears immediately', async () => {
    render(host())
    fireEvent.focus(button('sword'))
    expect(tooltips()).toHaveLength(1)
    fireEvent.blur(button('sword'))
    await advance(400)
    expect(tooltips()).toHaveLength(0)

    fireEvent.focus(button('ghost'))
    expect(tooltips()[0]).toHaveTextContent('Loading')
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(tooltips()).toHaveLength(0)
  })

  test('freezes on a generic Alt key and releases on blur or a move without Alt', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.keyDown(window, { key: 'Alt', code: '' })
    fireEvent.focus(button('axe'))
    fireEvent.blur(button('axe'))
    await advance(400)
    expect(tooltips()[0]).toHaveTextContent('detail sword')

    fireEvent.keyUp(window, { key: 'Alt', code: '' })
    expect(tooltips()).toHaveLength(1)

    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltRight' })
    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })
    fireEvent.pointerLeave(button('sword'))
    await advance(400)
    expect(tooltips()).toHaveLength(1)

    await move(900, 700, true)
    fireEvent.blur(window)
    await advance(400)
    expect(tooltips()).toHaveLength(0)
    fireEvent.keyUp(window, { key: 'x' })
    fireEvent.blur(window)
  })

  test('opens the deferred item when Alt is released over it', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    fireEvent.pointerLeave(button('sword'))
    fireEvent.pointerEnter(button('axe'))
    await move(110, 310, true)
    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })
    await advance(20)
    expect(tooltips()[0]).toHaveTextContent('detail axe')
  })

  test('stays open after Alt release while the pointer is on the tooltip', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.keyDown(window, { key: 'Alt', code: 'AltLeft' })
    fireEvent.pointerLeave(button('sword'))
    fireEvent.mouseEnter(tooltips()[0]!)
    fireEvent.mouseLeave(tooltips()[0]!)
    fireEvent.mouseEnter(tooltips()[0]!)
    await move(700, 700, true)
    fireEvent.keyUp(window, { key: 'Alt', code: 'AltLeft' })
    await advance(400)
    expect(tooltips()).toHaveLength(1)
  })
})

describe('pinned tooltips', () => {
  test('pins from the hover panel and drags the pinned panel', async () => {
    render(host())
    fireEvent.pointerEnter(button('sword'))
    fireEvent.click(button('Pin'))
    expect(screen.getByTestId('state')).toHaveTextContent('-|sword')

    const chrome = screen.getByText('Drag').parentElement!
    fireEvent.pointerDown(chrome, { clientX: 310, clientY: 110 })
    expect(document.body).toHaveClass('is-dragging-tooltip')
    await move(410, 210)
    expect(tooltips()[0]!.style.left).toBe('400px')
    expect(tooltips()[0]!.style.top).toBe('200px')
    fireEvent.pointerUp(window)
    expect(document.body).not.toHaveClass('is-dragging-tooltip')
    fireEvent.pointerUp(window)
  })

  test('offsets a second pin so panels do not stack, and unpins by toggling', () => {
    render(host())
    fireEvent.click(button('toggle sword'))
    fireEvent.click(button('toggle axe'))
    const [first, second] = tooltips()
    expect(first!.style.left === second!.style.left && first!.style.top === second!.style.top).toBe(false)
    fireEvent.pointerDown(screen.getAllByText('Drag')[0]!.parentElement!, { clientX: 1, clientY: 1 })
    fireEvent.pointerUp(window)
    fireEvent.click(button('toggle sword'))
    expect(screen.getByTestId('state')).toHaveTextContent('|axe')
  })

  test('hovering an already pinned item does not create a duplicate pin', () => {
    render(host())
    fireEvent.click(button('toggle sword'))
    fireEvent.pointerEnter(button('sword'))
    fireEvent.click(button('Pin'))
    expect(screen.getAllByRole('button', { name: 'Unpin' })).toHaveLength(1)
  })

  test('uses the default limit notice and dismisses everything when asked', () => {
    const view = render(host({ maxPins: 1 }))
    fireEvent.click(button('toggle sword'))
    fireEvent.click(button('toggle axe'))
    expect(screen.getByText('Unpin one item before pinning another.')).toBeInTheDocument()
    fireEvent.click(button('Pin'))
    expect(screen.getAllByRole('button', { name: 'Unpin' })).toHaveLength(1)
    view.rerender(host({ maxPins: 1, dismissPinnedWhen: true }))
    expect(tooltips()).toHaveLength(0)
  })

  test('compares only comparable pinned details', () => {
    render(
      host({
        canCompareDetail: (detail) => detail.name !== 'detail axe',
        renderCompare: (details, close) => (
          <div role="dialog">
            {details.map((detail) => detail.name).join(';')}
            <button type="button" onClick={close}>
              done
            </button>
          </div>
        ),
      }),
    )
    fireEvent.click(button('toggle sword'))
    fireEvent.click(button('toggle axe'))
    fireEvent.click(button('toggle ghost'))
    expect(tooltips()[2]).toHaveTextContent('Loading')
    expect(screen.getAllByRole('button', { name: 'Compare' })).toHaveLength(1)
    fireEvent.click(button('Compare'))
    expect(screen.getByRole('dialog')).toHaveTextContent('detail sworddone')
    fireEvent.click(button('done'))
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test('opens item details from the hover panel and closes the tooltip', () => {
    const opened = vi.fn()
    render(host({ onOpenItemDetails: opened }))
    fireEvent.pointerEnter(button('sword'))
    fireEvent.click(button('Details'))
    expect(opened).toHaveBeenCalledWith('sword')
    expect(tooltips()).toHaveLength(0)
  })
})

test('triggers fail loudly outside a tooltip host', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(() => render(<Triggers ids={[]} />)).toThrow('DetailTooltipHost')
})
