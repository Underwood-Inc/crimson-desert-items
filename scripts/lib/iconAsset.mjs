import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PUBLIC_ROOT = fileURLToPath(new URL('../../public', import.meta.url))
const ICONS_DIR = `${PUBLIC_ROOT}/icons`

export const THGL_ICON_CDN_BASE = 'https://cdn.th.gl/crimson-desert/icons/db'

export function iconRelPathFromBytes(bytes) {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 12)
  return `icons/${hash}.webp`
}

export function iconAbsolutePath(relPath) {
  const rel = relPath.startsWith('icons/') ? relPath : `icons/${relPath}`
  return `${PUBLIC_ROOT}/${rel}`
}

export function readIconBytes(relPath) {
  const abs = iconAbsolutePath(relPath)
  if (!existsSync(abs)) return null
  return readFileSync(abs)
}

export function installIconBytes(bytes, options = {}) {
  const rel = iconRelPathFromBytes(bytes)
  const abs = iconAbsolutePath(rel)
  if (!existsSync(abs)) {
    mkdirSync(ICONS_DIR, { recursive: true })
    if (!options.dryRun) {
      writeFileSync(abs, bytes)
    }
  }
  return rel
}

export function thglCdnUrlForGameKey(gameKey) {
  if (gameKey == null || gameKey === '') return null
  return `${THGL_ICON_CDN_BASE}/i${gameKey}.webp`
}

const ICON_FILE_IN_HTML =
  /cdn\.th\.gl\/crimson-desert\/icons\/db\/(i\d+(?:\.[0-9a-f]+)?\.webp)/gi

/** Primary game-item icon id embedded in th.gl item page HTML (prefers highest game key). */
export function parseThglItemIconFileFromHtml(html) {
  const matches = [...String(html).matchAll(ICON_FILE_IN_HTML)].map((m) => m[1])
  if (matches.length === 0) return null
  const scored = matches
    .map((file) => {
      const key = Number(file.match(/^i(\d+)/)?.[1] ?? 0)
      return { file, key }
    })
    .filter((row) => row.key >= 1000)
  scored.sort((a, b) => b.key - a.key)
  if (scored[0]?.file) return scored[0].file
  const anyHigh = matches
    .map((file) => ({ file, key: Number(file.match(/^i(\d+)/)?.[1] ?? 0) }))
    .filter((row) => row.key > 10)
    .sort((a, b) => b.key - a.key)
  if (anyHigh[0]?.file) return anyHigh[0].file
  return null
}

export async function fetchUrlBytes(url, options = {}) {
  const response = await fetch(url, {
    headers: options.headers,
    signal: options.signal ?? AbortSignal.timeout(options.timeoutMs ?? 60_000),
  })
  if (!response.ok) {
    return { ok: false, status: response.status, url }
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length < 32) {
    return { ok: false, status: response.status, url, reason: 'too_small' }
  }
  return { ok: true, status: response.status, url, bytes }
}