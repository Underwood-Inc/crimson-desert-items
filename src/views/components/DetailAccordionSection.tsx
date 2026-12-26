import { useEffect, useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cls, joinClasses } from '../cls.ts'
import styles from './DetailAccordionSection.module.scss'

export interface DetailAccordionSectionProps {
  title: string
  badge?: string | null
  searchBadge?: string | null
  defaultExpanded: boolean
  resetKey: string
  isFirst?: boolean
  children: ReactNode
}

export function DetailAccordionSection({
  title,
  badge,
  searchBadge,
  defaultExpanded,
  resetKey,
  isFirst = false,
  children,
}: DetailAccordionSectionProps) {
  const panelId = useId()
  const [expanded, setExpanded] = useState(defaultExpanded)

  useEffect(() => {
    setExpanded(defaultExpanded)
  }, [resetKey, defaultExpanded])

  const toggle = () => setExpanded((value) => !value)

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      toggle()
    }
  }

  return (
    <section
      className={joinClasses(
        cls(styles, 'detail-accordion-section'),
        isFirst ? cls(styles, 'detail-accordion-section--first') : null,
        expanded ? cls(styles, 'is-expanded') : null,
      )}
      data-detail-accordion-section={title}
    >
      <h3 className={cls(styles, 'detail-accordion-section__heading')}>
        <button
          type="button"
          className={cls(styles, 'detail-accordion-section__trigger')}
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={toggle}
          onKeyDown={onKeyDown}
        >
          <span className={cls(styles, 'detail-accordion-section__title')}>{title}</span>
          {badge ? (
            <span className={cls(styles, 'detail-accordion-section__badge')}>{badge}</span>
          ) : null}
          {searchBadge ? (
            <span className={cls(styles, 'detail-accordion-section__search-badge')}>{searchBadge}</span>
          ) : null}
          <span className={cls(styles, 'detail-accordion-section__chevron')} aria-hidden="true" />
        </button>
      </h3>
      <div id={panelId} className={cls(styles, 'detail-accordion-section__panel')} hidden={!expanded}>
        {children}
      </div>
    </section>
  )
}