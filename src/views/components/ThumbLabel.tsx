import { PriceCopy } from './Price.tsx'

export interface ThumbLabelProps {
  text: string
  imageUrl?: string | null
  missingImageText?: string
  className?: string
  assetBaseUrl?: string
}

export function ThumbLabel({ text, imageUrl, missingImageText, className, assetBaseUrl }: ThumbLabelProps) {
  return (
    <span className={['thumb-label', className].filter(Boolean).join(' ')}>
      {imageUrl ? <img className="thumb-label-image" src={imageUrl} alt="" /> : null}
      <span>{assetBaseUrl ? <PriceCopy text={text} assetBaseUrl={assetBaseUrl} /> : text}</span>
      {!imageUrl && missingImageText ? (
        <span className="thumb-label-missing">{missingImageText}</span>
      ) : null}
    </span>
  )
}
