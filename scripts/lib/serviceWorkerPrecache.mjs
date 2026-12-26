import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const PRECACHE_COIN_ICONS = new Set(['icons/coin_bronze.svg', 'icons/coin_silver.svg'])

/** @param {string} relativePath path under dist without leading ./ */
export function isHiddenDistPath(relativePath) {
  return relativePath.split('/').some((segment) => segment.startsWith('.'))
}

/** @param {string} relativePath path under dist without leading ./ */
export function shouldPrecacheDistFile(relativePath) {
  if (relativePath === 'sw.js') return false
  if (isHiddenDistPath(relativePath)) return false
  if (relativePath.startsWith('icons/')) return PRECACHE_COIN_ICONS.has(relativePath)
  return true
}

/** @param {string[]} relativeDistFiles */
export function buildPrecacheUrls(relativeDistFiles) {
  const paths = relativeDistFiles.filter(shouldPrecacheDistFile).sort()
  return [...new Set(['./', './index.html', ...paths.map((path) => `./${path}`)])]
}

/** @param {string} relativePath path under dist without leading ./ */
export function isRuntimeIconWebp(relativePath) {
  return relativePath.startsWith('icons/') && relativePath.endsWith('.webp')
}

/** @param {string[]} relativeDistFiles */
export function listRuntimeIconWebpPaths(relativeDistFiles) {
  return relativeDistFiles.filter(isRuntimeIconWebp).sort()
}

/**
 * @param {string} distRoot
 * @param {string[]} precacheUrls
 * @param {Buffer[]} [versionSalts] extra bytes mixed into the version (e.g. service worker template)
 * @param {string[]} [versionOnlyDistPaths] dist-relative paths whose bytes are hashed into the version but not precached
 */
export function computePrecacheContentVersion(
  distRoot,
  precacheUrls,
  versionSalts = [],
  versionOnlyDistPaths = [],
) {
  const hash = createHash('sha256')
  for (const salt of versionSalts) {
    hash.update(salt)
    hash.update('\0')
  }
  for (const url of [...precacheUrls].sort()) {
    hash.update(url)
    hash.update('\0')
    const filePath = resolvePrecacheFile(distRoot, url)
    if (filePath) hash.update(readFileSync(filePath))
    hash.update('\0')
  }
  for (const rel of [...versionOnlyDistPaths].sort()) {
    hash.update('runtime:')
    hash.update(rel)
    hash.update('\0')
    hash.update(readFileSync(join(distRoot, rel)))
    hash.update('\0')
  }
  return hash.digest('hex').slice(0, 12)
}

/** @param {string} distRoot @param {string} precacheUrl */
function resolvePrecacheFile(distRoot, precacheUrl) {
  if (precacheUrl === './') return join(distRoot, 'index.html')
  if (precacheUrl === './index.html') return join(distRoot, 'index.html')
  const withoutPrefix = precacheUrl.replace(/^\.\//, '')
  const relativePath = withoutPrefix.split('?')[0]
  return join(distRoot, relativePath)
}