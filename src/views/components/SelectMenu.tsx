import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import { cls } from '../cls.ts'
import styles from './SelectMenu.module.scss'
import { createPortal } from 'react-dom'
import { placeSelectMenu } from '../../molecules/ui/placeSelectMenu.ts'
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
  assetBaseUrl?: string
  /** Shown when searchable filtering leaves zero options. */
  emptySearchLabel?: string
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
  assetBaseUrl,
  emptySearchLabel = 'No matches',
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
    const placed = placeSelectMenu({
      trigger: {
        left: rect.left,
        top: rect.top,
        right: rect.right,
        bottom: rect.bottom,
        width: rect.width,
        height: rect.height,
      },
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuAlign,
    })
    setPosition({
      x: placed.left,
      y: placed.top,
      width: placed.width,
      maxHeight: placed.maxHeight,
    })
  }, [menuAlign])

  useLayoutEffect(() => {
    if (!open) return
    updatePosition()
  }, [open, updatePosition])

  useEffect(() => {
    if (!open) return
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
    <div className={cls(styles, 'portal-select')}>
      <button
        ref={triggerRef}
        type="button"
        className={cls(styles, 'portal-select-trigger')}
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
        <span className={cls(styles, 'portal-select-caret')} aria-hidden="true">
          ▾
        </span>
      </button>
      {open
        ? createPortal(
            <div
              ref={dropdownRef}
              className={cls(styles, 'portal-select-dropdown')}
              style={{
                left: position.x,
                top: position.y,
                width: position.width,
                maxHeight: position.maxHeight,
              }}
            >
              {searchable ? (
                <input
                  className={cls(styles, 'portal-select-search')}
                  value={query}
                  placeholder={searchPlaceholder}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    setHighlight(0)
                  }}
                  autoFocus
                />
              ) : null}
              <div className={cls(styles, 'portal-select-options')} role="listbox" id={listId}>
                {filtered.length === 0 ? (
                  <p className={cls(styles, 'portal-select-empty')} role="status">
                    {emptySearchLabel}
                  </p>
                ) : (
                  filtered.map((option, index) => (
                    <button
                      key={option.value || 'none'}
                      type="button"
                      role="option"
                      aria-selected={option.value === value}
                      className={cls(
                        styles,
                        'portal-select-option',
                        option.value === value && 'is-selected',
                        index === highlight && 'is-active',
                      )}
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
                  ))
                )}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  )
}