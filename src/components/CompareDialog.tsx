import type { ReactNode } from 'react'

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
    <div className="compare-dialog-backdrop" onClick={onClose}>
      <div
        className="compare-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="compare-dialog-header">
          <h2>{title}</h2>
          <div className="compare-dialog-actions">
            <button
              type="button"
              className={mode === 'cards' ? 'compare-mode is-active' : 'compare-mode'}
              onClick={() => onModeChange('cards')}
            >
              {cardsLabel}
            </button>
            <button
              type="button"
              className={mode === 'diff' ? 'compare-mode is-active' : 'compare-mode'}
              onClick={() => onModeChange('diff')}
            >
              {diffLabel}
            </button>
            <button type="button" className="compare-dialog-close" onClick={onClose}>
              {closeLabel}
            </button>
          </div>
        </header>
        <div className="compare-dialog-body">{children}</div>
      </div>
    </div>
  )
}
