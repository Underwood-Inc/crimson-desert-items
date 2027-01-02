export interface ThumbLabelProps {
  text: string
  imageUrl?: string | null
  missingImageText?: string
  className?: string
  assetBaseUrl?: string
  /** When true, marks catalog search matches in the label text (item surfaces only). */
  highlightSearch?: boolean
}

import { IconImage } from './IconImage.tsx'
import { cls, clsAllowGlobal, joinClasses } from '../cls.ts'
import styles from './ThumbLabel.module.scss'
import { SearchHighlightedText } from './SearchHighlightedText.tsx'

export function ThumbLabel({
  text,
  imageUrl,
  missingImageText,
  className,
  highlightSearch = false,
}: ThumbLabelProps) {
  const labelText = highlightSearch ? <SearchHighlightedText text={text} /> : text
  return (
    <span className={joinClasses(cls(styles, 'thumb-label'), className && clsAllowGlobal(className))}>
      {imageUrl ? <IconImage className={cls(styles, 'thumb-label-image')} src={imageUrl} alt="" loading="lazy" /> : null}
      {labelText}
      {!imageUrl && missingImageText ? (
        <span className={cls(styles, 'thumb-label-missing')}>{missingImageText}</span>
      ) : null}
    </span>
  )
}
