import { useEffect, useId, useRef, useState } from 'react'
import { cls } from '../cls.ts'
import {
  DEFAULT_SEARCH_DEBOUNCE_MS,
  useLocalSearchDraft,
} from '../hooks/useLocalSearchDraft.ts'
import styles from './SearchField.module.scss'

export interface SearchSuggestion {
  id: string
  label: string
  detail: string
  insertText: string
}

export interface SearchFieldProps {
  committedValue: string
  onDebouncedChange: (value: string) => void
  onImmediateChange: (value: string) => void
  onDraftChange?: (value: string) => void
  debounceMs?: number
  placeholder?: string
  hint?: string
  clearLabel?: string
  inputId?: string
  recentSearches?: string[]
  suggestionsForDraft?: (draft: string) => SearchSuggestion[]
  recentLabel?: string
  clearRecentLabel?: string
  removeRecentLabel?: string
  suggestionLabel?: string
  onPickRecent?: (value: string) => void
  onRemoveRecent?: (value: string) => void
  onClearRecent?: () => void
  onPickSuggestion?: (suggestion: SearchSuggestion) => void
  onCommit?: (value: string) => void
  /** Increment to force local draft to match committed value (e.g. Clear filters). */
  syncToken?: number
}

export function SearchField({
  committedValue,
  onDebouncedChange,
  onImmediateChange,
  onDraftChange,
  debounceMs = DEFAULT_SEARCH_DEBOUNCE_MS,
  placeholder = 'Search...',
  hint,
  clearLabel = 'Clear search',
  inputId,
  recentSearches = [],
  suggestionsForDraft,
  recentLabel = 'Recent searches',
  clearRecentLabel = 'Clear recent searches',
  removeRecentLabel = 'Remove recent search',
  suggestionLabel = 'Search filters',
  onPickRecent,
  onRemoveRecent,
  onClearRecent,
  onPickSuggestion,
  onCommit,
  syncToken = 0,
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const composingRef = useRef(false)
  const generatedId = useId()
  const id = inputId ?? generatedId
  const [focused, setFocused] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [draft, setDraftValue] = useLocalSearchDraft(
    committedValue,
    onDebouncedChange,
    debounceMs,
    syncToken,
  )
  const suggestions = suggestionsForDraft?.(draft) ?? []
  const showRecent = focused && !draft.trim() && recentSearches.length > 0
  const showSuggestions = focused && suggestions.length > 0
  const recentOpen = showRecent
  const suggestionOpen = showSuggestions
  const menuOpen = recentOpen || suggestionOpen

  useEffect(() => {
    onDraftChange?.(draft)
  }, [draft, onDraftChange])

  useEffect(() => {
    setActiveIndex(0)
  }, [draft, showRecent, showSuggestions, suggestions.length, recentSearches.length])

  const commit = (next: string) => {
    onCommit?.(next)
  }

  const pickSuggestion = (suggestion: SearchSuggestion) => {
    onPickSuggestion?.(suggestion)
    inputRef.current?.focus()
  }

  const pickRecent = (recent: string) => {
    onPickRecent?.(recent)
    commit(recent)
    inputRef.current?.focus()
  }

  return (
    <div>
      <div className={cls(styles, 'search-wrap')}>
        <span className={cls(styles, 'search-icon')} aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
            <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="2" />
            <path d="M16 16l5.5 5.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <input
          ref={inputRef}
          id={id}
          className={cls(styles, 'search-input')}
          type="text"
          inputMode="search"
          enterKeyHint="search"
          value={draft}
          placeholder={placeholder}
          onChange={(event) => {
            const next = event.target.value
            if (composingRef.current) {
              setDraftValue(next, { paintOnly: true })
              return
            }
            setDraftValue(next)
          }}
          onCompositionStart={() => {
            composingRef.current = true
          }}
          onCompositionEnd={(event) => {
            composingRef.current = false
            setDraftValue(event.currentTarget.value)
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            window.setTimeout(() => setFocused(false), 120)
            if (draft.trim()) commit(draft)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setFocused(false)
              return
            }
            if (!menuOpen) {
              if (event.key === 'Enter' && draft.trim()) commit(draft)
              return
            }
            const count = suggestionOpen ? suggestions.length : recentSearches.length
            if (event.key === 'ArrowDown') {
              event.preventDefault()
              setActiveIndex((current) => (current + 1) % count)
              return
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault()
              setActiveIndex((current) => (current - 1 + count) % count)
              return
            }
            if (event.key === 'Enter' || event.key === 'Tab') {
              event.preventDefault()
              if (suggestionOpen) {
                const suggestion = suggestions[activeIndex]
                if (suggestion) pickSuggestion(suggestion)
                return
              }
              if (event.key === 'Tab') return
              const recent = recentSearches[activeIndex]
              if (recent) pickRecent(recent)
            }
          }}
          autoComplete="off"
          spellCheck={false}
          aria-autocomplete="list"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? `${id}-menu` : undefined}
        />
        {draft.trim() ? (
          <button
            className={cls(styles, 'search-clear')}
            type="button"
            aria-label={clearLabel}
            title={clearLabel}
            onClick={() => {
              setDraftValue('')
              onImmediateChange('')
              inputRef.current?.focus()
            }}
          >
            ×
          </button>
        ) : null}
        {menuOpen ? (
          <div className={cls(styles, 'search-menu')} id={`${id}-menu`} role="listbox">
            {suggestionOpen ? (
              <>
                <div className={cls(styles, 'search-menu-head')}>{suggestionLabel}</div>
                {suggestions.map((suggestion, index) => (
                  <button
                    key={suggestion.id}
                    type="button"
                    role="option"
                    aria-selected={index === activeIndex}
                    className={cls(
                      styles,
                      'search-menu-option',
                      index === activeIndex && 'is-active',
                    )}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pickSuggestion(suggestion)}
                  >
                    <span>{suggestion.label}</span>
                    <span className={cls(styles, 'search-menu-detail')}>{suggestion.detail}</span>
                  </button>
                ))}
              </>
            ) : (
              <>
                <div className={cls(styles, 'search-menu-head')}>
                  <span>{recentLabel}</span>
                  <button
                    type="button"
                    className={cls(styles, 'search-menu-clear')}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => onClearRecent?.()}
                  >
                    {clearRecentLabel}
                  </button>
                </div>
                {recentSearches.map((recent, index) => (
                  <div
                    key={recent}
                    className={cls(
                      styles,
                      'search-menu-recent',
                      index === activeIndex && 'is-active',
                    )}
                  >
                    <button
                      type="button"
                      role="option"
                      aria-selected={index === activeIndex}
                      className={cls(styles, 'search-menu-option')}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => pickRecent(recent)}
                    >
                      {recent}
                    </button>
                    <button
                      type="button"
                      className={cls(styles, 'search-menu-remove')}
                      aria-label={`${removeRecentLabel}: ${recent}`}
                      title={removeRecentLabel}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => onRemoveRecent?.(recent)}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </>
            )}
          </div>
        ) : null}
      </div>
      {hint ? <p className={cls(styles, 'search-hint')}>{hint}</p> : null}
    </div>
  )
}