import { ThumbLabel } from './ThumbLabel.tsx'
import { cls } from '../cls.ts'
import styles from './DrillBar.module.scss'

export interface DrillCrumb {
  label: string
  onClick: () => void
  imageUrl?: string | null
  missingImageText?: string
}

export interface DrillBarProps {
  crumbs: DrillCrumb[]
  navLabel: string
}

export function DrillBar({ crumbs, navLabel }: DrillBarProps) {
  return (
    <nav className={cls(styles, 'drill-bar', 'drill-bar--page')} aria-label={navLabel}>
      {crumbs.map((crumb) => (
        <button key={crumb.label} type="button" onClick={crumb.onClick}>
          <ThumbLabel
            text={crumb.label}
            imageUrl={crumb.imageUrl}
            missingImageText={crumb.missingImageText}
          />
        </button>
      ))}
    </nav>
  )
}
