export interface SortColumnHeaderProps {
  label: string
  sortKey: string
  activeKey: string
  direction: 'asc' | 'desc'
  onSort: (key: string) => void
  className?: string
}

/** Shared sortable column header with direction indicator and aria-sort. */
export function SortColumnHeader({
  label,
  sortKey,
  activeKey,
  direction,
  onSort,
  className,
}: SortColumnHeaderProps) {
  const active = activeKey === sortKey
  return (
    <button
      type="button"
      className={active ? `sort-header is-active ${className ?? ''}`.trim() : `sort-header ${className ?? ''}`.trim()}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(sortKey)}
    >
      <span>{label}</span>
      <span className="sort-indicator" aria-hidden="true">
        {active ? (direction === 'asc' ? '▲' : '▼') : ''}
      </span>
    </button>
  )
}