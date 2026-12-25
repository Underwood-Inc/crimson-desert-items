import styles from './SortColumnHeader.module.scss'
import { cls, joinClasses } from '../cls.ts'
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
      className={joinClasses(cls(styles, 'sort-header', active && 'is-active'), className)}
      aria-sort={active ? (direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      onClick={() => onSort(sortKey)}
    >
      <span>{label}</span>
      <span className={cls(styles, 'sort-indicator')} aria-hidden="true">
        {active ? (direction === 'asc' ? '▲' : '▼') : ''}
      </span>
    </button>
  )
}