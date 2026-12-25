export interface ThumbLabelProps {
  text: string
  imageUrl?: string | null
  missingImageText?: string
  className?: string
  assetBaseUrl?: string
}

import { IconImage } from './IconImage.tsx'
import { cls, clsAllowGlobal, joinClasses } from '../cls.ts'
import styles from './ThumbLabel.module.scss'

export function ThumbLabel({ text, imageUrl, missingImageText, className }: ThumbLabelProps) {
  return (
    <span className={joinClasses(cls(styles, 'thumb-label'), className && clsAllowGlobal(className))}>
      {imageUrl ? <IconImage className={cls(styles, 'thumb-label-image')} src={imageUrl} alt="" loading="lazy" /> : null}
      <span>{text}</span>
      {!imageUrl && missingImageText ? (
        <span className={cls(styles, 'thumb-label-missing')}>{missingImageText}</span>
      ) : null}
    </span>
  )
}
