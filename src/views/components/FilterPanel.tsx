import { useState } from 'react'
import { SearchField, type SearchSuggestion } from './SearchField.tsx'
import { SelectMenu } from './SelectMenu.tsx'

export interface FilterOption {
  value: string
  label: string
  imageUrl?: string | null
  missingImageText?: string
}

export interface FilterSelect {
  id: string
  label: string
  value: string
  options: FilterOption[]
  disabled?: boolean
  searchable?: boolean
  searchPlaceholder?: string
  menuAlign?: 'start' | 'end'
  avoidSelector?: string
  assetBaseUrl?: string
  onChange: (value: string) => void
}

export interface FilterToggle {
  id: string
  label: string
  checked: boolean
  disabled?: boolean
  title?: string
  onChange: (checked: boolean) => void
}

export interface FilterPanelProps {
  searchValue: string
  searchLabel: string
  searchPlaceholder: string
  searchSyntax: string
  searchHint: string
  onSearchChange: (value: string) => void
  recentSearches?: string[]
  searchSuggestions?: SearchSuggestion[]
  recentLabel?: string
  clearRecentLabel?: string
  removeRecentLabel?: string
  suggestionLabel?: string
  showRecentSearches?: boolean
  showSearchSuggestions?: boolean
  onPickRecentSearch?: (value: string) => void
  onRemoveRecentSearch?: (value: string) => void
  onClearRecentSearches?: () => void
  onPickSearchSuggestion?: (suggestion: SearchSuggestion) => void
  onSearchCommit?: (value: string) => void
  primarySelects: FilterSelect[]
  overflowLabel: string
  overflowSelects: FilterSelect[]
  toggles: FilterToggle[]
  /** Drawer body uses full-width fields; desktop keeps compact toolbar. */
  layout?: 'toolbar' | 'drawer'
}

function CompactSelect({ field }: { field: FilterSelect }) {
  return (
    <div className="compact-field">
      <span>{field.label}</span>
      <SelectMenu
        ariaLabel={field.label}
        value={field.value}
        options={field.options}
        disabled={field.disabled}
        searchable={field.searchable}
        searchPlaceholder={field.searchPlaceholder}
        menuAlign={field.menuAlign}
        avoidSelector={field.avoidSelector}
        assetBaseUrl={field.assetBaseUrl}
        onChange={field.onChange}
      />
    </div>
  )
}

export function FilterPanel({
  searchValue,
  searchLabel,
  searchPlaceholder,
  searchSyntax,
  searchHint,
  onSearchChange,
  recentSearches,
  searchSuggestions,
  recentLabel,
  clearRecentLabel,
  removeRecentLabel,
  suggestionLabel,
  showRecentSearches,
  showSearchSuggestions,
  onPickRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  onPickSearchSuggestion,
  onSearchCommit,
  primarySelects,
  overflowLabel,
  overflowSelects,
  toggles,
  layout = 'toolbar',
}: FilterPanelProps) {
  const [overflowOpen, setOverflowOpen] = useState(false)
  const toolbarClass =
    layout === 'drawer' ? 'toolbar toolbar-compact toolbar-drawer' : 'toolbar toolbar-compact'

  return (
    <section className={toolbarClass}>
      <div className="toolbar-main">
        <div className="compact-field search-field">
          <label htmlFor="catalog-search">{searchLabel}</label>
          <details className="search-syntax-disclosure">
            <summary>Search syntax</summary>
            <p className="search-syntax">
              {searchSyntax} {searchHint}
            </p>
          </details>
          <SearchField
            value={searchValue}
            onChange={onSearchChange}
            placeholder={searchPlaceholder}
            inputId="catalog-search"
            hint={undefined}
            recentSearches={recentSearches}
            suggestions={searchSuggestions}
            recentLabel={recentLabel}
            clearRecentLabel={clearRecentLabel}
            removeRecentLabel={removeRecentLabel}
            suggestionLabel={suggestionLabel}
            showRecent={showRecentSearches}
            showSuggestions={showSearchSuggestions}
            onPickRecent={onPickRecentSearch}
            onRemoveRecent={onRemoveRecentSearch}
            onClearRecent={onClearRecentSearches}
            onPickSuggestion={onPickSearchSuggestion}
            onCommit={onSearchCommit}
          />
        </div>
        {primarySelects.map((field) => (
          <CompactSelect key={field.id} field={field} />
        ))}
        {toggles.map((toggle) => (
          <label className="toggle compact-toggle" key={toggle.id} title={toggle.title}>
            <input
              type="checkbox"
              checked={toggle.checked}
              disabled={toggle.disabled}
              onChange={(event) => toggle.onChange(event.target.checked)}
            />
            {toggle.label}
          </label>
        ))}
        <button
          type="button"
          className={overflowOpen ? 'toolbar-more is-open' : 'toolbar-more'}
          aria-expanded={overflowOpen}
          title={searchHint}
          onClick={() => setOverflowOpen((open) => !open)}
        >
          {overflowLabel}
        </button>
      </div>
      {overflowOpen ? (
        <div className="toolbar-overflow">
          {overflowSelects.map((field) => (
            <CompactSelect key={field.id} field={field} />
          ))}
        </div>
      ) : null}
    </section>
  )
}
