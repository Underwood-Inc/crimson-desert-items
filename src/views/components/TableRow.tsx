import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import listStyles from './ListPanel.module.scss'
import iconStyles from './TableRow.module.scss'
import { IconImage } from './IconImage.tsx'
import { ThumbLabel } from './ThumbLabel.tsx'

export interface TableCellModel {
  key: string
  text: string
  node?: ReactNode
  className?: string
  imageUrl?: string | null
  missingImageText?: string
}

export interface TableRowProps {
  active: boolean
  imageUrl: string | null
  imageFallback: string
  cells: TableCellModel[]
  onPointerEnter: (element: HTMLElement) => void
  onPointerLeave: () => void
  onFocus: (element: HTMLElement) => void
  onBlur: () => void
  onActivate: (element: HTMLElement) => void
}

export function TableRow({
  active,
  imageUrl,
  imageFallback,
  cells,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onActivate,
}: TableRowProps) {
  return (
    <button
      type="button"
      className={cls(listStyles, 'item-row', active && 'is-active')}
      data-detail-trigger=""
      onMouseEnter={(event) => onPointerEnter(event.currentTarget)}
      onMouseLeave={onPointerLeave}
      onFocus={(event) => onFocus(event.currentTarget)}
      onBlur={onBlur}
      onClick={(event) => onActivate(event.currentTarget)}
    >
      {imageUrl ? (
        <IconImage
          className={cls(iconStyles, 'item-icon')}
          src={imageUrl}
          loading="lazy"
          fallback={<span className={cls(iconStyles, 'icon-fallback', 'item-icon')}>{imageFallback}</span>}
        />
      ) : (
        <span className={cls(iconStyles, 'icon-fallback', 'item-icon')}>{imageFallback}</span>
      )}
      {cells.map((cell) => (
        <span key={cell.key} className={cell.className}>
          {cell.imageUrl !== undefined || cell.missingImageText ? (
            <ThumbLabel
              text={cell.text}
              imageUrl={cell.imageUrl}
              missingImageText={cell.missingImageText}
            />
          ) : (
            cell.node ?? cell.text
          )}
        </span>
      ))}
    </button>
  )
}
