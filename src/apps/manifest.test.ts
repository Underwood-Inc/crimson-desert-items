import { readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'

describe('web app manifest', () => {
  test('declares name, icons, theme color, and display mode with relative paths', () => {
    const manifest = JSON.parse(readFileSync(new URL('../../public/manifest.json', import.meta.url), 'utf8')) as {
      name: string
      short_name: string
      start_url: string
      scope: string
      display: string
      theme_color: string
      icons: Array<{ src: string; sizes: string; type: string }>
    }

    expect(manifest.name).toBe('Crimson Desert Items')
    expect(manifest.short_name.length).toBeGreaterThan(0)
    expect(manifest.display).toBe('standalone')
    expect(manifest.theme_color).toBe('#1a1611')
    expect(manifest.start_url).toBe('./')
    expect(manifest.scope).toBe('./')
    expect(manifest.icons.some((icon) => icon.sizes === '192x192')).toBe(true)
    expect(manifest.icons.some((icon) => icon.sizes === '512x512')).toBe(true)
    expect(manifest.icons.every((icon) => icon.src.startsWith('./') && icon.type === 'image/png')).toBe(true)
  })
})
