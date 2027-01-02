import type { ReactNode } from 'react'
import { buildItemLocationHash } from '../../molecules/catalog/catalogUrlState.ts'
import { cls } from '../cls.ts'
import styles from './CatalogItemAnchor.module.scss'

export function CatalogItemAnchor({
  itemId,
  className,
  children,
}: {
  itemId: string | null
  className?: string
  children: ReactNode
}) {
  if (!itemId) {
    return <span className={className}>{children}</span>
  }
  return (
    <a className={[cls(styles, 'catalog-item-anchor'), className].filter(Boolean).join(' ')} href={buildItemLocationHash(itemId)}>
      {children}
    </a>
  )
}