import type { ReactNode } from 'react'
import { cls, clsAllowGlobal, joinClasses } from '../cls.ts'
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
  return (
    <article
      className={joinClasses(
        clsAllowGlobal(appStyles, styles, className, surface === 'float' && 'surface-float', surface === 'embedded' && 'surface-embedded'),
        surface === 'float' ? 'detail-surface-float' : null,
        surface === 'float' ? FLOATING_DETAIL_CARD_CLASS : null,
        compareCompact ? 'is-compare-compact' : null,
      )}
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
        {sections.map((section, sectionIndex) => (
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
        ))}
      </div>
    </article>
  )
}
