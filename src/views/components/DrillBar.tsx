import { ThumbLabel } from './ThumbLabel.tsx'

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
    <nav className="drill-bar" aria-label={navLabel}>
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
