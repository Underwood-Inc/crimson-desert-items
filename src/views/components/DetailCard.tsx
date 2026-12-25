import { useMemo, type ReactNode } from 'react'
import { cls, clsAllowGlobal, joinClasses } from '../cls.ts'
import { partitionEmbeddedDetailSections } from '../../molecules/catalog/embeddedDetailColumns.ts'
import { useMediaQuery } from '../hooks/useMediaQuery.ts'
import iconStyles from './IconImage.module.scss'
import appStyles from '../App.module.scss'
import styles from './DetailCard.module.scss'
import { detailMetricTableSpecs } from '../../molecules/ui/tableColumnPresets.ts'
import { IconImage } from './IconImage.tsx'
import { ResizableHtmlTable, ResizableHtmlTh } from './ResizableHtmlTable.tsx'
import { ThumbLabel } from './ThumbLabel.tsx'
import {
  FLOATING_DETAIL_BODY_CLASS,
  FLOATING_DETAIL_CARD_CLASS,
  FLOATING_DETAIL_HEADER_CLASS,
} from '../../molecules/catalog/detailSurfaceClasses.ts'

export interface DetailTableCell {
  text: string
  node?: ReactNode
  mark?: string
  tone?: 'up' | 'down' | 'same' | 'mixed'
}

export interface DetailTableSection {
  kind: 'table'
  title: string
  columns: string[]
  rows: Array<Array<string | DetailTableCell>>
  tableClassName?: string
}

export interface DetailListSection {
  kind: 'list'
  title: string
  items: string[]
}

export interface DetailTextSection {
  kind: 'text'
  title: string
  text: string
}

export interface DetailNodeSection {
  kind: 'node'
  title: string
  node: ReactNode
}

export type DetailSection = DetailTableSection | DetailListSection | DetailTextSection | DetailNodeSection

export interface DetailMetaLine {
  text: string
  imageUrl?: string | null
  missingImageText?: string
}

export interface DetailCardProps {
  title: string
  titleClassName?: string
  metaLines: Array<string | DetailMetaLine>
  imageUrl: string | null
  imageFallback: string
  sections: DetailSection[]
  className?: string
  /** Pinned/hover floating panels need interior padding and a split scroll layout. */
  surface?: 'float' | 'embedded'
  /** Compact header/metrics when embedded inside compare cards. */
  compareCompact?: boolean
}

export function DetailCard({
  title,
  titleClassName,
  metaLines,
  imageUrl,
  imageFallback,
  sections,
  className,
  surface = 'float',
  compareCompact = false,
}: DetailCardProps) {
  const embeddedPageLayout = surface === 'embedded' && !compareCompact
  const desktopTwoColumn = useMediaQuery('(min-width: 960px)')
  const columnPlan = useMemo(
    () => (embeddedPageLayout ? partitionEmbeddedDetailSections(sections) : null),
    [embeddedPageLayout, sections],
  )
  const useTwoColumnEmbedded = embeddedPageLayout && desktopTwoColumn && columnPlan?.twoColumn === true

  function renderSection(section: DetailSection, sectionIndex: number) {
    return (
      <section className={cls(styles, 'tooltip-section')} key={`${section.title}-${sectionIndex}`}>
        {section.kind === 'node' ? section.node : <h3>{section.title}</h3>}
        {section.kind === 'text' ? <p>{section.text}</p> : null}
        {section.kind === 'list' ? (
          <div className={cls(styles, 'tooltip-notes')}>
            {section.items.map((item, index) => (
              <p
                className={cls(styles, /^\d+\.\s+\S/.test(item.trim()) ? 'tooltip-step' : 'tooltip-note')}
                key={`${section.title}-${index}`}
              >
                {item}
              </p>
            ))}
          </div>
        ) : null}
        {section.kind === 'table' ? (
          <ResizableHtmlTable
            tableId={`detail-metric-${section.title}`}
            layoutKey={`cols-${section.columns.length}`}
            className={cls(styles, section.tableClassName ?? 'metric-table')}
            columns={detailMetricTableSpecs(section.columns)}
            renderHead={({ resizeHandleProps }) => (
              <tr>
                {section.columns.map((column, columnIndex) => (
                  <ResizableHtmlTh key={column} resizeHandle={resizeHandleProps(columnIndex)}>
                    {column}
                  </ResizableHtmlTh>
                ))}
              </tr>
            )}
            renderBody={() =>
              section.rows.map((row, rowIndex) => (
                <tr key={`${section.title}-${rowIndex}`}>
                  {row.map((cell, index) => {
                    const model = typeof cell === 'string' ? { text: cell } : cell
                    return (
                      <td
                        key={`${section.title}-${rowIndex}-${index}`}
                        className={cls(styles, 'metric-cue', model.tone && `is-${model.tone}`)}
                      >
                        {model.mark ? <span className={cls(styles, 'metric-mark')}>{model.mark}</span> : null}
                        {model.node ?? model.text}
                      </td>
                    )
                  })}
                </tr>
              ))
            }
          />
        ) : null}
      </section>
    )
  }

  const embeddedLayoutAttr =
    embeddedPageLayout && columnPlan
      ? columnPlan.twoColumn
        ? 'two'
        : 'single'
      : undefined

  return (
    <article
      className={joinClasses(
        clsAllowGlobal(appStyles, styles, className, surface === 'float' && 'surface-float', surface === 'embedded' && 'surface-embedded'),
        surface === 'float' ? 'detail-surface-float' : null,
        surface === 'float' ? FLOATING_DETAIL_CARD_CLASS : null,
        compareCompact ? 'is-compare-compact' : null,
        useTwoColumnEmbedded ? cls(styles, 'is-embedded-two-column') : null,
      )}
      data-embedded-layout={embeddedLayoutAttr}
    >
      <header
        className={joinClasses(
          cls(styles, 'tooltip-header'),
          surface === 'float' ? FLOATING_DETAIL_HEADER_CLASS : null,
        )}
      >
        {imageUrl ? (
          <IconImage
            className={cls(styles, 'tooltip-icon')}
            src={imageUrl}
            loading="eager"
            fallback={
              <span className={joinClasses(cls(iconStyles, 'icon-fallback'), cls(styles, 'tooltip-icon'))}>
                {imageFallback}
              </span>
            }
          />
        ) : (
          <span className={joinClasses(cls(iconStyles, 'icon-fallback'), cls(styles, 'tooltip-icon'))}>
            {imageFallback}
          </span>
        )}
        <div>
          <h2 className={clsAllowGlobal(appStyles, titleClassName)}>{title}</h2>
          {metaLines.map((line) => {
            const meta = typeof line === 'string' ? { text: line } : line
            return (
              <div className={cls(styles, 'tooltip-meta')} key={meta.text}>
                {meta.imageUrl !== undefined || meta.missingImageText ? (
                  <ThumbLabel
                    text={meta.text}
                    imageUrl={meta.imageUrl}
                    missingImageText={meta.missingImageText}
                  />
                ) : (
                  meta.text
                )}
              </div>
            )
          })}
        </div>
      </header>
      <div
        className={joinClasses(
          cls(styles, 'tooltip-body'),
          surface === 'float' ? FLOATING_DETAIL_BODY_CLASS : null,
        )}
      >
        {useTwoColumnEmbedded && columnPlan ? (
          <div className={cls(styles, 'tooltip-body-columns')}>
            <div className={cls(styles, 'tooltip-body-column')} data-embedded-detail-column="left">
              {columnPlan.left.map((section, sectionIndex) => renderSection(section, sectionIndex))}
            </div>
            <div className={cls(styles, 'tooltip-body-column')} data-embedded-detail-column="right">
              {columnPlan.right.map((section, sectionIndex) =>
                renderSection(section, columnPlan.left.length + sectionIndex),
              )}
            </div>
          </div>
        ) : (
          sections.map((section, sectionIndex) => renderSection(section, sectionIndex))
        )}
      </div>
    </article>
  )
}
