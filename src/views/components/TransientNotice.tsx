import { cls } from '../cls.ts'
import styles from './TransientNotice.module.scss'

export interface TransientNoticeProps {
  message: string | null
  onDismiss: () => void
  dismissLabel?: string
}

export function TransientNotice({
  message,
  onDismiss,
  dismissLabel = 'Dismiss notice',
}: TransientNoticeProps) {
  if (!message) return null

  return (
    <div
      className={cls(styles, 'transient-notice')}
      role="status"
      data-testid="transient-notice"
      onClick={onDismiss}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onDismiss()
        }
      }}
    >
      <span className={cls(styles, 'transient-notice-text')}>{message}</span>
      <button
        type="button"
        className={cls(styles, 'transient-notice-dismiss')}
        aria-label={dismissLabel}
        onClick={(event) => {
          event.stopPropagation()
          onDismiss()
        }}
      >
        ×
      </button>
    </div>
  )
}