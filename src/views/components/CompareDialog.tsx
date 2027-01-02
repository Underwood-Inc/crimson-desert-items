import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './CompareDialog.module.scss'

export interface CompareDialogProps {
  open: boolean
  title: string
  closeLabel: string
  cardsLabel: string
  diffLabel: string
  mode: 'cards' | 'diff'
  onModeChange: (mode: 'cards' | 'diff') => void
  onClose: () => void
  children: ReactNode
}

export function CompareDialog({
  open,
  title,
  closeLabel,
  cardsLabel,
  diffLabel,
  mode,
  onModeChange,
  onClose,
  children,
}: CompareDialogProps) {
  if (!open) return null

  return (
    <div
      className={cls(styles, 'compare-dialog-backdrop')}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className={cls(styles, 'compare-dialog')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header className={cls(styles, 'compare-dialog-header')}>
          <h2>{title}</h2>
          <div className={cls(styles, 'compare-dialog-actions')}>
            <button
              type="button"
              className={cls(styles, mode === 'cards' ? 'compare-mode is-active' : 'compare-mode')}
              onClick={() => onModeChange('cards')}
            >
              {cardsLabel}
            </button>
            <button
              type="button"
              className={cls(styles, mode === 'diff' ? 'compare-mode is-active' : 'compare-mode')}
              onClick={() => onModeChange('diff')}
            >
              {diffLabel}
            </button>
            <button type="button" className={cls(styles, 'compare-dialog-close')} onClick={onClose}>
              {closeLabel}
            </button>
          </div>
        </header>
        <div className={cls(styles, 'compare-dialog-body')}>{children}</div>
      </div>
    </div>
  )
}
