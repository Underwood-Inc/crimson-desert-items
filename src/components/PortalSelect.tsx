import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { createPortal } from 'react-dom'

export interface PortalSelectOption {
  value: string
  label: string
  group?: string
}

export interface PortalSelectProps {
  value: string
  onChange: (value: string) => void
  options: PortalSelectOption[]
  placeholder?: string
  searchable?: boolean
  ariaLabel: string
}

export function PortalSelect({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  searchable = false,
  ariaLabel,
}: PortalSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [position, setPosition] = useState({ x: 0, y: 0, width: 0 })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const listId = useId()

  const selected = options.find((option) => option.value === value)

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase()
    if (!needle) return options
    return options.filter((option) => option.label.toLowerCase().includes(needle))
  }, [options, query])

  const updatePosition = useCallback(() => {
    const rect = triggerRef.current?.getBoundingClientRect()
    if (!rect) return
    const width = Math.max(rect.width, 240)
    const left = Math.min(rect.left, window.innerWidth - width - 8)
    const below = window.innerHeight - rect.bottom
    const openUp = below < 280 && rect.top > below
    setPosition({
      x: Math.max(8, left),
      y: openUp ? Math.max(8, rect.top - 360) : rect.bottom + 4,
      width,
    })
  }, [])

  useEffect(() => {
    if (!open) return
    updatePosition()
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node
      if (triggerRef.current?.contains(target) || dropdownRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    window.addEventListener('mousedown', onPointer)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
      window.removeEventListener('mousedown', onPointer)
    }
  }, [open, updatePosition])

  const choose = (next: string) => {
    onChange(next)
    setOpen(false)
    setQuery('')
    triggerRef.current?.focus()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setOpen(true)
    }
  }

  return (
    <div className="portal-select">
      <button
        ref={triggerRef}
        type="button"
        className="portal-select-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onKeyDown}
      >
        <span>{selected?.label ?? placeholder}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {open
        ? createPortal(
            <div
              ref={dropdownRef}
              className="portal-select-dropdown"
              style={{ left: position.x, top: position.y, width: position.width }}
            >
              {searchable ? (
                <input
                  className="portal-select-search"
                  value={query}
                  placeholder="Search metrics..."
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setHighlight(0)
                  }}
                  autoFocus
                />
              ) : null}
              <div className="portal-select-options" role="listbox" id={listId}>
                {filtered.map((option, index) => (
                  <button
                    key={option.value || 'none'}
                    type="button"
                    role="option"
                    aria-selected={option.value === value}
                    className={[
                      'portal-select-option',
                      option.value === value ? 'is-selected' : '',
                      index === highlight ? 'is-active' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onMouseEnter={() => setHighlight(index)}
                    onClick={() => choose(option.value)}
                  >
                    {option.group ? `${option.group} · ${option.label}` : option.label}
                  </button>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}
