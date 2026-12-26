import { HighlightedText, type HighlightedTextProps } from './HighlightedText.tsx'
import { useSearchHighlight } from '../search/SearchHighlightContext.tsx'

export function SearchHighlightedText({
  text,
  patterns: patternsOverride,
  ...rest
}: Omit<HighlightedTextProps, 'patterns'> & { patterns?: HighlightedTextProps['patterns'] }) {
  const { patterns, active } = useSearchHighlight()
  if (!active && !patternsOverride?.length) {
    return <span className={rest.className}>{text}</span>
  }
  return <HighlightedText text={text} patterns={patternsOverride ?? patterns} {...rest} />
}