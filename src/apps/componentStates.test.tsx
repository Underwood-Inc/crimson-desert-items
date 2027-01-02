/** @vitest-environment jsdom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ComponentProps } from 'react'
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest'
import type { RefinementLevelView } from '../molecules/catalog/refinementView.ts'
import type { ColumnResizeSpec } from '../molecules/ui/columnResize.ts'
import { cls, clsAllowGlobal, joinClasses } from '../views/cls.ts'
import { ColumnResizeHandle } from '../views/components/ColumnResizeHandle.tsx'
import { RefinementGauge, RefinementSingle } from '../views/components/RefinementGauge.tsx'
import { StatsBlock, type StatsBlockEntry } from '../views/components/StatsBlock.tsx'
import { useResizableColumns } from '../views/hooks/useResizableColumns.ts'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
})

describe('css module class resolution', () => {
  const styles = { card: 'card_hash', active: 'active_hash' }

  test('joins hashed tokens and rejects unknown ones', () => {
    expect(cls(styles, 'card active', false, null, undefined, true, '  ')).toBe('card_hash active_hash')
    expect(() => cls(styles, 'missing')).toThrow('missing from active, card')
    expect(() => cls({}, 'missing')).toThrow('resolved at access time')
    expect(joinClasses('a', false, null, undefined, 'b')).toBe('a b')
  })

  test('searches several modules and lets rarity classes through', () => {
    expect(clsAllowGlobal(styles, { extra: 'extra_hash' }, 'card extra rarity-epic', false, null, true, ' ')).toBe(
      'card_hash extra_hash rarity-epic',
    )
    expect(() => clsAllowGlobal(styles, {}, 'nope')).toThrow('#0:active, card #1:(css module')
  })
})

const readout = (extra: Partial<RefinementLevelView> = {}): RefinementLevelView => ({
  level: 2,
  label: '+2',
  reachedFrom: null,
  stats: [],
  statText: [],
  materials: [],
  materialText: [],
  materialSets: [],
  alternatives: [],
  priceLabel: 'Cost',
  price: null,
  priceSilver: null,
  extra: [],
  storedLevels: [],
  notes: [],
  ...extra,
})

function gauge(props: Partial<ComponentProps<typeof RefinementGauge>> = {}) {
  return (
    <RefinementGauge
      title="Refinement"
      interactive
      minLevel={0}
      maxLevel={4}
      minLabel="+0"
      maxLabel="+4"
      level={2}
      readout={readout()}
      curves={[]}
      altLevels={[]}
      artifactLevel={null}
      leftover={[]}
      statsLabel="Stats"
      materialsLabel="Materials"
      orLabel="or"
      alternativesHeading="Alternatives"
      pathCopy={{
        materialsPath: 'Materials path',
        duplicateGearPath: 'Duplicate',
        alternativePath: 'Alternative',
        refinementStep: (from, to) => `${from} to ${to}`,
      }}
      reachedFromLabel="From"
      altMarkerLabel="Alt level"
      artifactMarkerLabel="Artifact level"
      assetBaseUrl="/"
      {...props}
    />
  )
}

describe('refinement gauge', () => {
  beforeAll(() => {
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} })
  })
  afterAll(() => vi.unstubAllGlobals())

  test('steps the level with arrows, Home, End, and the wheel while focused', () => {
    const change = vi.fn()
    render(gauge({ onLevelChange: change }))
    const slider = screen.getByRole('slider')
    for (const key of ['ArrowRight', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'Home', 'End', 'Tab']) {
      fireEvent.keyDown(slider, { key })
    }
    expect(change.mock.calls.map((call) => call[0])).toEqual([3, 3, 1, 1, 0, 4])

    change.mockClear()
    fireEvent.wheel(slider, { deltaY: 1 })
    expect(change).not.toHaveBeenCalled()
    slider.focus()
    fireEvent.wheel(slider, { deltaY: 1 })
    fireEvent.wheel(slider, { deltaY: -1 })
    fireEvent.wheel(slider, { deltaX: 1 })
    expect(change.mock.calls.map((call) => call[0])).toEqual([3, 1, 3])
  })

  test('picks the level under the pointer while the button is held', () => {
    const change = vi.fn()
    HTMLElement.prototype.setPointerCapture = vi.fn()
    render(gauge({ onLevelChange: change }))
    const slider = screen.getByRole('slider')
    vi.spyOn(slider, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 100 } as DOMRect)
    const pointer = (type: string, clientX: number, buttons: number) =>
      fireEvent(slider, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX, buttons }), { pointerId: 1 }))
    pointer('pointerdown', 100, 1)
    pointer('pointermove', 25, 0)
    pointer('pointermove', 25, 1)
    expect(change.mock.calls.map((call) => call[0])).toEqual([4, 1])
  })

  test('ignores input when locked', () => {
    const change = vi.fn()
    render(gauge({ interactive: false, onLevelChange: change, compact: true }))
    const slider = screen.getByRole('slider')
    fireEvent.keyDown(slider, { key: 'End' })
    fireEvent.wheel(slider, { deltaY: 1 })
    fireEvent.pointerDown(slider)
    expect(change).not.toHaveBeenCalled()
    expect(slider).toHaveAttribute('aria-disabled', 'true')
  })

  test('shows markers, stats, materials, price, and notes for the level', () => {
    render(
      gauge({
        suppressSectionTitle: true,
        altLevels: [2],
        artifactLevel: 3,
        curves: [
          { label: 'Attack', range: '1 → 5', values: [1, 2, 3], price: false },
          { label: 'Price', range: '1 → 5', values: [1, 2, 3, 4, 5], price: true },
        ],
        leftover: ['Fusion', 'Keep me'],
        readout: readout({
          reachedFrom: '+1',
          stats: [{ label: 'Attack', value: '3', delta: '+1', stored: ['Attack 3'] }],
          materials: [{ quantity: '2', name: 'Iron', icon: null }],
          price: '12 silver',
          notes: [{ label: 'Note', text: 'Rare' }],
        }),
      }),
    )
    expect(screen.queryByRole('heading', { name: 'Refinement' })).toBeNull()
    expect(screen.getByText('Alt level')).toBeInTheDocument()
    expect(screen.getByText('Artifact level')).toBeInTheDocument()
    expect(screen.getByText('From +1')).toBeInTheDocument()
    expect(screen.getByText('12 silver')).toBeInTheDocument()
    expect(screen.getByText('Keep me')).toBeInTheDocument()
    expect(screen.queryByText('Fusion')).toBeNull()
  })

  test('renders coin prices and labeled leftover notes', () => {
    render(
      gauge({
        readout: readout({ statText: ['Glows'], materialSets: [{ chips: [{ quantity: '1', name: 'Coal', icon: null }], stored: [] }], priceSilver: 250 }),
        leftoverNotes: [{ label: 'Source', text: 'Forge only' }],
      }),
    )
    expect(screen.getByText('Source')).toBeInTheDocument()
    expect(screen.getByText('Glows')).toBeInTheDocument()
    expect(screen.getByText('Cost').parentElement).toHaveTextContent('2.5')
  })

  test('shows a single-level card with text or coin price', () => {
    const view = render(<RefinementSingle title="T" label="+0" lines={['Attack 1']} priceText="free" />)
    expect(screen.getByText('Price').parentElement).toHaveTextContent('free')
    view.rerender(
      <RefinementSingle title="T" label="+0" lines={[]} priceLabel="Cost" priceSilver={100} assetBaseUrl="/" suppressSectionTitle />,
    )
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByText('Cost').parentElement).toHaveTextContent('1')
    view.rerender(<RefinementSingle title="T" label="+0" lines={[]} />)
    expect(screen.queryByText('Price')).toBeNull()
  })
})

describe('stats block', () => {
  test('groups every entry kind in order', () => {
    const entries: StatsBlockEntry[] = [
      { kind: 'chip', chip: { label: 'Attack', value: '5' } },
      { kind: 'chip', chip: { label: 'Buy', value: '250', valueKind: 'price' } },
      { kind: 'chip', chip: { label: 'Sell price', value: 'n/a', valueKind: 'price' } },
      { kind: 'chip', chip: { label: 'Toll', value: '300', valueKind: 'price' } },
      { kind: 'chip', chip: { label: 'Mood', value: 'calm', valueKind: 'price' } },
      { kind: 'chip', chip: { label: 'Worth', value: '', valueCopper: 500 } },
      { kind: 'chip', chip: { label: 'Rank', value: 'High', valueKind: 'text' } },
      { kind: 'chip', chip: { label: 'Bare', value: '' } },
      { kind: 'line', text: '1. First step' },
      { kind: 'line', text: 'Plain line' },
      { kind: 'vendor', seller: 'Al', shop: 'Iron Hut', priceCopper: 200, requirement: 'Trust 2 required' },
      { kind: 'vendor', seller: 'Bo', shop: '', priceCopper: 100, priceLabel: 'Buyback' },
      { kind: 'vendor', seller: '', shop: 'Vale Stall', prices: [{ label: 'Sell price', copper: Number.NaN }] },
      { kind: 'vendor', seller: '', shop: '' },
      { kind: 'compactRow', segments: ['a', 'b'] },
      { kind: 'compactRow', segments: ['c', 'd'] },
      { kind: 'npcTrustList', intro: 'Trusted by', rows: [{ npc: 'Ann', location: 'Vale', chanceLabel: null }] },
      { kind: 'entryTable', columns: [{ id: 'details', label: 'Details' }], rows: [['Wolf']] },
      { kind: 'entryTable', columns: [{ id: 'name', label: 'Name' }], rows: [['Bear']] },
      { kind: 'dispatchOperationList', intro: 'Dispatch', operations: [] },
      { kind: 'craftRecipe', ingredients: [] },
      { kind: 'unknown' } as unknown as StatsBlockEntry,
    ]
    const view = render(<StatsBlock chips={[]} lines={[]} entries={entries} assetBaseUrl="/" />)
    const text = view.container.textContent ?? ''
    for (const expected of ['Al at Iron Hut', 'Trust 2 required', 'Buyback', 'Vale Stall', 'Unknown', 'Guaranteed', 'Wolf', 'Bear', 'Bare', 'calm']) {
      expect(text).toContain(expected)
    }
    expect(screen.getByText('1. First step').closest('p')).toHaveAttribute('class')
    expect(screen.getByText('Plain line').closest('p')).not.toHaveAttribute('class')
  })

  test('builds entries from chips and lines when none are given', () => {
    const view = render(<StatsBlock chips={[{ label: 'Rank', value: 'High' }]} lines={['Footnote']} assetBaseUrl="/" />)
    expect(view.container).toHaveTextContent('RankHighFootnote')
  })
})

const columns: ColumnResizeSpec[] = [{ id: 'name', label: 'Name', defaultWidthPx: 180, minWidthPx: 80, maxWidthPx: 400 }]

function Columns({ specs = columns }: { specs?: ColumnResizeSpec[] }) {
  const { columnWidths, resizeHandleProps, gridTemplateColumns } = useResizableColumns({
    tableId: 'drag-table',
    layoutKey: 'unit',
    columns: specs,
    leadingFixedPx: 10,
    gapPx: 4,
    horizontalPaddingPx: 0,
  })
  const handle = resizeHandleProps(0)
  const missing = resizeHandleProps(5)
  return (
    <div>
      <output>{columnWidths.join(',')}|{gridTemplateColumns ?? 'none'}</output>
      <ColumnResizeHandle {...handle} />
      <ColumnResizeHandle {...missing} />
    </div>
  )
}

describe('column resizing', () => {
  const setup = () => {
    let captured = false
    HTMLElement.prototype.setPointerCapture = vi.fn(() => {
      captured = true
    })
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => captured)
    HTMLElement.prototype.releasePointerCapture = vi.fn(() => {
      captured = false
    })
    render(<Columns />)
    const handle = screen.getByRole('separator', { name: 'Resize Name column' })
    const send = (target: Element | Window, type: string, clientX: number, pointerId = 1) =>
      act(() => {
        target.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX }), { pointerId }))
      })
    const widths = () => screen.getByText(/\|/).textContent!.split('|')[0]
    return { handle, send, widths }
  }

  test('drags to a new width and persists it on release', () => {
    const { handle, send, widths } = setup()
    send(handle, 'pointermove', 500)
    send(handle, 'pointerdown', 100)
    send(handle, 'pointermove', 150, 2)
    send(handle, 'pointermove', 150)
    expect(widths()).toBe('230')
    send(handle, 'pointerup', 150)
    expect(document.body).not.toHaveClass('is-column-resizing')
    expect(JSON.stringify(localStorage)).toContain('230')
    send(handle, 'pointerup', 150)
  })

  test('cancelling restores the stored width', () => {
    const { handle, send, widths } = setup()
    send(handle, 'pointerdown', 100)
    send(handle, 'pointermove', 160)
    send(handle, 'pointercancel', 160)
    expect(widths()).toBe('180')
    send(handle, 'pointercancel', 160)
    expect(widths()).toBe('180')
  })

  test('finishes the drag when the pointer is released outside the handle', () => {
    const { handle, send, widths } = setup()
    send(handle, 'pointerdown', 100)
    send(handle, 'pointermove', 120)
    send(window, 'pointerup', 120)
    expect(widths()).toBe('200')
    expect(document.body).not.toHaveClass('is-column-resizing')
  })

  test('ignores handles for columns that do not exist', () => {
    const { send, widths } = setup()
    const missing = screen.getByRole('separator', { name: 'Resize Column 6 column' })
    send(missing, 'pointerdown', 100)
    fireEvent.keyDown(missing, { key: 'ArrowRight' })
    fireEvent.keyDown(missing, { key: 'Enter' })
    expect(widths()).toBe('180')
    expect(document.body).not.toHaveClass('is-column-resizing')
  })

  test('has no grid template without columns', () => {
    render(<Columns specs={[]} />)
    expect(screen.getByText('|none')).toBeInTheDocument()
  })
})
