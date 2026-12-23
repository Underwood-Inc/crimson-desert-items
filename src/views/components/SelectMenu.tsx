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
import { ThumbLabel } from './ThumbLabel.tsx'

export interface SelectMenuOption {
  value: string
  label: string
  group?: string
  imageUrl?: string | null
  missingImageText?: string
}

export interface SelectMenuProps {
  value: string
  onChange: (value: string) => void
  options: SelectMenuOption[]
  placeholder?: string
  searchable?: boolean
  searchPlaceholder?: string
  ariaLabel: string
  disabled?: boolean
  menuAlign?: 'start' | 'end'
  avoidSelector?: string
  assetBaseUrl?: string
}

export function SelectMenu({
  value,
  onChange,
  options,
  placeholder = 'Select...',
  searchable = false,
  searchPlaceholder = 'Search...',
  ariaLabel,
  disabled = false,
  menuAlign = 'start',
  avoidSelector,
  assetBaseUrl,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const [position, setPosition] = useState({ x: 0, y: 0, width: 0, maxHeight: 360 })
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
    const margin = 8
    const preferredLeft = menuAlign === 'end' ? rect.right - width : rect.left
    const left = Math.min(Math.max(margin, preferredLeft), window.innerWidth - width - margin)
    const spaceBelow = window.innerHeight - rect.bottom - margin
    const spaceAbove = rect.top - margin
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow
    const maxHeight = Math.max(180, Math.min(520, openUp ? spaceAbove - 4 : spaceBelow - 4))
    const top = openUp ? Math.max(margin, rect.top - maxHeight - 4) : rect.bottom + 4
    let nextLeft = left
    if (avoidSelector) {
      const menuBox = { left: nextLeft, right: nextLeft + width, top, bottom: top + maxHeight }
      const blockers = [...document.querySelectorAll(avoidSelector)]
        .map((element) => element.getBoundingClientRect())
        .filter(
          (box) =>
            !(
              menuBox.right <= box.left ||
              menuBox.left >= box.right ||
              menuBox.bottom <= box.top ||
              menuBox.top >= box.bottom
            ),
        )
      if (blockers.length > 0) {
        const clearLeft = Math.min(...blockers.map((box) => box.left)) - width - margin
        if (clearLeft >= margin) nextLeft = clearLeft
      }
    }
    setPosition({
      x: nextLeft,
      y: top,
      width,
      maxHeight,
    })
  }, [avoidSelector, menuAlign])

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
    if (disabled) return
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
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((current) => !current)
        }}
        onKeyDown={onKeyDown}
      >
        <ThumbLabel
          text={selected?.label ?? placeholder}
          imageUrl={selected?.imageUrl}
          missingImageText={selected?.missingImageText}
          assetBaseUrl={assetBaseUrl}
        />
        <span className="portal-select-caret" aria-hidden="true">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={dropdownRef}
              className="portal-select-dropdown"
              style={{
                left: position.x,
                top: position.y,
                width: position.width,
                maxHeight: position.maxHeight,
              }}
            >
              {searchable ? (
                <input
                  className="portal-select-search"
                  value={query}
                  placeholder={searchPlaceholder}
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
                    <ThumbLabel
                      text={option.group ? `${option.group} · ${option.label}` : option.label}
                      imageUrl={option.imageUrl}
                      missingImageText={option.missingImageText}
                      assetBaseUrl={assetBaseUrl}
                    />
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
