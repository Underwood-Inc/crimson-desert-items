import { useState, type ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './IconImage.module.scss'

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
      <span className={[cls(styles, 'icon-fallback'), className].filter(Boolean).join(' ')} aria-hidden={alt === ''}>
        {alt || null}
      </span>
    )
  }

  return (
    <span
      className={[cls(styles, 'icon-image', loaded ? 'is-loaded' : 'is-loading'), className]
        .filter(Boolean)
        .join(' ')}
    >
      {!loaded ? <span className={cls(styles, 'icon-image-placeholder')} aria-hidden="true" /> : null}
      <img
        className={cls(styles, 'icon-image-img')}
        src={src}
        alt={alt}
        loading={loading}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
    </span>
  )
}