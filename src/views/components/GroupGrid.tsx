import { EmptyState, type EmptyStateProps } from './EmptyState.tsx'
import { cls } from '../cls.ts'
import drillStyles from './DrillBar.module.scss'
import listStyles from './ListPanel.module.scss'
import styles from './GroupGrid.module.scss'
import { ThumbLabel } from './ThumbLabel.tsx'

export interface GroupCrumb {
  label: string
  onClick: () => void
  imageUrl?: string | null
  missingImageText?: string
}

export interface GroupCardModel {
  key: string
  title: string
  countText: string
  detailText: string
  imageUrl?: string | null
  missingImageText?: string
  onClick: () => void
}

export interface GroupGridProps {
  crumbs: GroupCrumb[]
  cards: GroupCardModel[]
  emptyState: EmptyStateProps
  navLabel: string
  footerText: string
  hintText: string
}

export function GroupGrid({
  crumbs,
  cards,
  emptyState,
  navLabel,
  footerText,
  hintText,
}: GroupGridProps) {
  return (
    <div className={cls(listStyles, 'list-panel', 'list-panel--fill')}>
      <nav className={cls(drillStyles, 'drill-bar')} aria-label={navLabel}>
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
      <div className={cls(listStyles, 'list-title-bar')}>{hintText}</div>
      <div className={cls(styles, cards.length === 0 ? 'group-scroll is-empty' : 'group-scroll')}>
        {cards.length === 0 ? (
          <EmptyState {...emptyState} />
        ) : (
          cards.map((card) => (
            <button key={card.key} type="button" className={cls(styles, 'group-card')} onClick={card.onClick}>
              <span className={cls(styles, 'group-card-title')}>
                <ThumbLabel
                  text={card.title}
                  imageUrl={card.imageUrl}
                  missingImageText={card.missingImageText}
                />
              </span>
              <span className={cls(styles, 'group-card-count')}>{card.countText}</span>
              <span className={cls(styles, 'group-card-rarity')}>{card.detailText}</span>
            </button>
          ))
        )}
      </div>
      <div className={cls(listStyles, 'list-footer')}>
        <span>{footerText}</span>
        <span className={cls(listStyles, 'list-footer-hint')}>{hintText}</span>
      </div>
    </div>
  )
}
