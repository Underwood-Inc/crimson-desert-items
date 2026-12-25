import type { ReactNode } from 'react'
import { cls, clsAllowGlobal } from '../cls.ts'
import appStyles from '../App.module.scss'
import catalogStyles from '../containers/CatalogTable.module.scss'
import styles from './TableRow.module.scss'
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
      className={clsAllowGlobal(appStyles, styles, active ? 'item-row is-active' : 'item-row')}
      data-detail-trigger=""
      onMouseEnter={(event) => onPointerEnter(event.currentTarget)}
      onMouseLeave={onPointerLeave}
      onFocus={(event) => onFocus(event.currentTarget)}
      onBlur={onBlur}
      onClick={(event) => onActivate(event.currentTarget)}
    >
      {imageUrl ? (
        <IconImage
          className={cls(styles, 'item-icon')}
          src={imageUrl}
          loading="lazy"
          fallback={<span className={cls(styles, 'icon-fallback item-icon')}>{imageFallback}</span>}
        />
      ) : (
        <span className={cls(styles, 'icon-fallback item-icon')}>{imageFallback}</span>
      )}
      {cells.map((cell) => (
        <span key={cell.key} className={clsAllowGlobal(appStyles, styles, catalogStyles, cell.className)}>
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
