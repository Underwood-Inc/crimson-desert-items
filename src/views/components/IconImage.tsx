import { useState, type ReactNode } from 'react'

export interface IconImageProps {
  src: string
  className?: string
  alt?: string
  loading?: 'lazy' | 'eager'
  fallback?: ReactNode
}

/**
 * Inline icon with a muted placeholder until the image loads. Keeps layout stable and
 * respects prefers-reduced-motion for the shimmer.
 */
export function IconImage({ src, className, alt = '', loading = 'lazy', fallback }: IconImageProps) {
  const [loaded, setLoaded] = useState(false)
  const [failed, setFailed] = useState(false)

  if (failed) {
    if (fallback) return <>{fallback}</>
    return (
      <span className={['icon-fallback', className].filter(Boolean).join(' ')} aria-hidden={alt === ''}>
        {alt || null}
      </span>
    )
  }

  const shellClass = ['icon-image', className, loaded ? 'is-loaded' : 'is-loading'].filter(Boolean).join(' ')

  return (
    <span className={shellClass}>
      {!loaded ? <span className="icon-image-placeholder" aria-hidden="true" /> : null}
      <img
        className="icon-image-img"
        src={src}
        alt={alt}
        loading={loading}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    </span>
  )
}