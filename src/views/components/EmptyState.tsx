import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './EmptyState.module.scss'

export interface EmptyStateProps {
  heading: string
  explanation: string
  actionLabel?: string
  onAction?: () => void
  icon?: ReactNode
}

function DefaultEmptyIcon() {
  return (
    <svg className={cls(styles, 'empty-state-icon')} viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="27" cy="27" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M38 38 L52 52" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      <path d="M20 27 H34" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

export function EmptyState({
  heading,
  explanation,
  actionLabel,
  onAction,
  icon,
}: EmptyStateProps) {
  return (
    <div className={cls(styles, 'empty-state')}>
      {icon ?? <DefaultEmptyIcon />}
      <h2>{heading}</h2>
      <p>{explanation}</p>
      {actionLabel && onAction ? (
        <button type="button" className={cls(styles, 'empty-state-action')} onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  )
}
