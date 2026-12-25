import { createPortal } from 'react-dom'
import { cls } from '../cls.ts'
import styles from './SideSheet.module.scss'
import { useEffect, useId, type ReactNode } from 'react'

export interface SideSheetProps {
  open: boolean
  title: string
  closeLabel: string
  onClose: () => void
  children: ReactNode
}

/**
 * End-side panel (navigation drawer / filter sheet). Backdrop click and Escape close.
 */
export function SideSheet({ open, title, closeLabel, onClose, children }: SideSheetProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className={cls(styles, 'side-sheet-root')} data-side-sheet="">
      <button type="button" className={cls(styles, 'side-sheet-backdrop')} aria-label={closeLabel} onClick={onClose} />
      <div
        className={cls(styles, 'side-sheet-panel')}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className={cls(styles, 'side-sheet-head')}>
          <h2 id={titleId}>{title}</h2>
          <button type="button" className={cls(styles, 'side-sheet-close')} onClick={onClose}>
            {closeLabel}
          </button>
        </header>
        <div className={cls(styles, 'side-sheet-body')}>{children}</div>
      </div>
    </div>,
    document.body,
  )
}