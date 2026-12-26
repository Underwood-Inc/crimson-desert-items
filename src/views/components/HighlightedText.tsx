import { cls } from '../cls.ts'
import type { HighlightPattern, TextSegment } from '../../molecules/search/highlightPattern.ts'
import { segmentHighlightText } from '../../molecules/search/highlightPattern.ts'
import styles from './HighlightedText.module.scss'

export interface HighlightedTextProps {
  text: string
  patterns?: readonly HighlightPattern[]
  segments?: readonly TextSegment[]
  className?: string
}

export function HighlightedText({ text, patterns = [], segments, className }: HighlightedTextProps) {
  const resolved =
    segments ?? (patterns.length > 0 ? segmentHighlightText(text, patterns) : [{ kind: 'plain' as const, text }])

  if (resolved.length === 1 && resolved[0]?.kind === 'plain') {
    return <span className={className}>{text}</span>
  }

  return (
    <span className={className ?? cls(styles, 'highlighted-text')}>
      {resolved.map((segment, index) =>
        segment.kind === 'mark' ? (
          <mark key={`${index}-${segment.text}`} className={cls(styles, 'highlighted-text__mark')}>
            {segment.text}
          </mark>
        ) : (
          <span key={`${index}-${segment.text}`}>{segment.text}</span>
        ),
      )}
    </span>
  )
}