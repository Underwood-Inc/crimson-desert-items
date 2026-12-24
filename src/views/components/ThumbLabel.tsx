export interface ThumbLabelProps {
  text: string
  imageUrl?: string | null
  missingImageText?: string
  className?: string
  assetBaseUrl?: string
}

import { IconImage } from './IconImage.tsx'

export function ThumbLabel({ text, imageUrl, missingImageText, className }: ThumbLabelProps) {
  return (
    <span className={['thumb-label', className].filter(Boolean).join(' ')}>
      {imageUrl ? <IconImage className="thumb-label-image" src={imageUrl} alt="" loading="lazy" /> : null}
      <span>{text}</span>
      {!imageUrl && missingImageText ? (
        <span className="thumb-label-missing">{missingImageText}</span>
      ) : null}
    </span>
  )
}
