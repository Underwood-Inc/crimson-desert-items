import { useId, useRef } from 'react'

export interface AdvancedSearchInputProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  inputId?: string
  showHint?: boolean
  onClear?: () => void
}

export function AdvancedSearchInput({
  value,
  onChange,
  placeholder = 'Search... (use "quotes" for exact, space for AND, | for OR, * for prefix)',
  inputId,
  showHint = true,
  onClear,
}: AdvancedSearchInputProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const generatedId = useId()
  const id = inputId ?? generatedId

  const handleClear = () => {
    onChange('')
    inputRef.current?.focus()
    onClear?.()
  }

  return (
    <div>
      <div className="search-wrap">
        <span className="search-icon" aria-hidden="true">
          ⌕
        </span>
        <input
          ref={inputRef}
          id={id}
          className="search-input"
          type="search"
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
        {value.trim() ? (
          <button
            className="search-clear"
            type="button"
            aria-label="Clear search"
            title="Clear search"
            onClick={handleClear}
          >
            ×
          </button>
        ) : null}
      </div>
      {showHint ? (
        <p className="search-hint">
          Use quotes for exact phrases, space for AND, | for OR, and trailing * for prefix.
        </p>
      ) : null}
    </div>
  )
}
