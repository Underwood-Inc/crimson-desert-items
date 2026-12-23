import { useId, useRef } from 'react'

export interface SearchFieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  hint?: string
  clearLabel?: string
  inputId?: string
}

export function SearchField({
  value,
  onChange,
  placeholder = 'Search...',
  hint,
  clearLabel = 'Clear search',
  inputId,
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const generatedId = useId()
  const id = inputId ?? generatedId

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
            aria-label={clearLabel}
            title={clearLabel}
            onClick={() => {
              onChange('')
              inputRef.current?.focus()
            }}
          >
            ×
          </button>
        ) : null}
      </div>
      {hint ? <p className="search-hint">{hint}</p> : null}
    </div>
  )
}
