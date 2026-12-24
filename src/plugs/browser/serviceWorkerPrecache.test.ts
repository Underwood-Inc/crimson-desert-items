import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  buildPrecacheUrls,
  computePrecacheContentVersion,
  isHiddenDistPath,
  isRuntimeIconWebp,
  listRuntimeIconWebpPaths,
  shouldPrecacheDistFile,
} from '../../../scripts/lib/serviceWorkerPrecache.mjs'
import { describe, expect, test } from 'vitest'

describe('service worker precache policy', () => {
  test('drops dotfiles such as .nojekyll from precache candidates', () => {
    expect(isHiddenDistPath('.nojekyll')).toBe(true)
    expect(shouldPrecacheDistFile('.nojekyll')).toBe(false)
  })

  test('precaches currency coin svgs but not item icon webps', () => {
    expect(shouldPrecacheDistFile('icons/coin_bronze.svg')).toBe(true)
    expect(shouldPrecacheDistFile('icons/coin_silver.svg')).toBe(true)
    expect(shouldPrecacheDistFile('icons/3997e698f31c.webp')).toBe(false)
  })

  test('buildPrecacheUrls keeps shell assets and excludes bulk icons', () => {
    const urls = buildPrecacheUrls([
      'assets/index-abc.js',
      'data/crimson-desert-items.sqlite',
      '.nojekyll',
      'icons/coin_bronze.svg',
      'icons/deadbeef.webp',
    ])
    expect(urls).toContain('./data/crimson-desert-items.sqlite')
    expect(urls).toContain('./icons/coin_bronze.svg')
    expect(urls).not.toContain('./.nojekyll')
    expect(urls).not.toContain('./icons/deadbeef.webp')
  })

  test('cache version changes when a runtime icon webp changes without touching precache list', () => {
    const dist = mkdtempSync(join(tmpdir(), 'sw-icon-version-'))
    mkdirSync(join(dist, 'icons'), { recursive: true })
    writeFileSync(join(dist, 'index.html'), '<html>app</html>', 'utf8')
    writeFileSync(join(dist, 'icons', 'a.webp'), 'v1', 'utf8')
    const urls = ['./', './index.html']
    const icons = ['icons/a.webp']
    const before = computePrecacheContentVersion(dist, urls, [], icons)
    writeFileSync(join(dist, 'icons', 'a.webp'), 'v2', 'utf8')
    const after = computePrecacheContentVersion(dist, urls, [], icons)
    expect(before).not.toBe(after)
    expect(isRuntimeIconWebp('icons/a.webp')).toBe(true)
    expect(listRuntimeIconWebpPaths(['icons/a.webp', 'assets/x.js'])).toEqual(['icons/a.webp'])
  })

  test('cache version changes when precached file contents change', () => {
    const dist = mkdtempSync(join(tmpdir(), 'sw-precache-'))
    writeFileSync(join(dist, 'index.html'), '<html>one</html>', 'utf8')
    writeFileSync(join(dist, 'coin.txt'), 'bronze', 'utf8')
    const urls = ['./', './index.html', './coin.txt']
    const before = computePrecacheContentVersion(dist, urls)
    writeFileSync(join(dist, 'coin.txt'), 'silver', 'utf8')
    const after = computePrecacheContentVersion(dist, urls)
    expect(before).not.toBe(after)
  })
})