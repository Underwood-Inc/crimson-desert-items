import { useState } from 'react'
import { cls } from '../cls.ts'
import appStyles from '../App.module.scss'
import styles from './FilterPanel.module.scss'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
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
  committedSearchValue: string
  onSearchDebouncedChange: (value: string) => void
  onSearchImmediateChange: (value: string) => void
  onSearchDraftChange?: (value: string) => void
  suggestionsForDraft?: (draft: string) => SearchSuggestion[]
  searchLabel: string
  searchPlaceholder: string
  searchSyntax: string
  searchHint: string
  recentSearches?: string[]
  recentLabel?: string
  clearRecentLabel?: string
  removeRecentLabel?: string
  suggestionLabel?: string
  onPickRecentSearch?: (value: string) => void
  onRemoveRecentSearch?: (value: string) => void
  onClearRecentSearches?: () => void
  onPickSearchSuggestion?: (suggestion: SearchSuggestion) => void
  onSearchCommit?: (value: string) => void
  searchSyncToken?: number
  primarySelects: FilterSelect[]
  overflowLabel: string
  overflowSelects: FilterSelect[]
  toggles: FilterToggle[]
  /** Drawer body uses full-width fields; desktop keeps compact toolbar. */
  layout?: 'toolbar' | 'drawer'
}

function CompactSelect({ field }: { field: FilterSelect }) {
  return (
    <div className={cls(styles, 'compact-field')}>
      <span>{field.label}</span>
      <SelectMenu
        ariaLabel={field.label}
        value={field.value}
        options={field.options}
        disabled={field.disabled}
        searchable={field.searchable}
        searchPlaceholder={field.searchPlaceholder}
        menuAlign={field.menuAlign}
        assetBaseUrl={field.assetBaseUrl}
        emptySearchLabel={CATALOG_COPY.selectNoMatches}
        onChange={field.onChange}
      />
    </div>
  )
}

export function FilterPanel({
  committedSearchValue,
  onSearchDebouncedChange,
  onSearchImmediateChange,
  onSearchDraftChange,
  suggestionsForDraft,
  searchLabel,
  searchPlaceholder,
  searchSyntax,
  searchHint,
  recentSearches,
  recentLabel,
  clearRecentLabel,
  removeRecentLabel,
  suggestionLabel,
  onPickRecentSearch,
  onRemoveRecentSearch,
  onClearRecentSearches,
  onPickSearchSuggestion,
  onSearchCommit,
  searchSyncToken,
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
    <section className={cls(appStyles, toolbarClass)}>
      <div className={cls(styles, 'toolbar-main')}>
        <div className={cls(styles, 'compact-field search-field')}>
          <label htmlFor="catalog-search">{searchLabel}</label>
          <details className={cls(styles, 'search-syntax-disclosure')}>
            <summary>Search syntax</summary>
            <p className={cls(styles, 'search-syntax')}>
              {searchSyntax} {searchHint}
            </p>
          </details>
          <SearchField
            committedValue={committedSearchValue}
            onDebouncedChange={onSearchDebouncedChange}
            onImmediateChange={onSearchImmediateChange}
            onDraftChange={onSearchDraftChange}
            suggestionsForDraft={suggestionsForDraft}
            placeholder={searchPlaceholder}
            inputId="catalog-search"
            hint={undefined}
            recentSearches={recentSearches}
            recentLabel={recentLabel}
            clearRecentLabel={clearRecentLabel}
            removeRecentLabel={removeRecentLabel}
            suggestionLabel={suggestionLabel}
            onPickRecent={onPickRecentSearch}
            onRemoveRecent={onRemoveRecentSearch}
            onClearRecent={onClearRecentSearches}
            onPickSuggestion={onPickSearchSuggestion}
            onCommit={onSearchCommit}
            syncToken={searchSyncToken}
          />
        </div>
        {primarySelects.map((field) => (
          <CompactSelect key={field.id} field={field} />
        ))}
        {toggles.map((toggle) => (
          <label className={cls(styles, 'toggle compact-toggle')} key={toggle.id} title={toggle.title}>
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
          className={cls(styles, overflowOpen ? 'toolbar-more is-open' : 'toolbar-more')}
          aria-expanded={overflowOpen}
          title={searchHint}
          onClick={() => setOverflowOpen((open) => !open)}
        >
          {overflowLabel}
        </button>
      </div>
      {overflowOpen ? (
        <div className={cls(styles, 'toolbar-overflow')}>
          {overflowSelects.map((field) => (
            <CompactSelect key={field.id} field={field} />
          ))}
        </div>
      ) : null}
    </section>
  )
}
