import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { auditMissingItemIcons } from './syncItemIcons.mjs'
import {
  fetchUrlBytes,
  installIconBytes,
  parseThglItemIconFileFromHtml,
  THGL_ICON_CDN_BASE,
} from './iconAsset.mjs'
import { loadIconManifest } from './thglIconManifest.mjs'

const MANIFEST_PATH = fileURLToPath(
  new URL('../../data/scraped/thgl-item-icon-manifest.json', import.meta.url),
)
const OVERRIDES_PATH = fileURLToPath(
  new URL('../../data/scraped/catalog-icon-thgl-href-overrides.json', import.meta.url),
)
/**
 * Download th.gl CDN icons from committed manifest and set items.icon to content-addressed paths.
 * @param {import('node:sqlite').DatabaseSync} db
 */
export async function loadMergedIconManifest(options = {}) {
  const manifestPath = options.manifestPath ?? MANIFEST_PATH
  const manifest = existsSync(manifestPath) ? loadIconManifest(manifestPath) : {}
  if (!existsSync(OVERRIDES_PATH)) return manifest
  const overrides = JSON.parse(readFileSync(OVERRIDES_PATH, 'utf8')).entries ?? {}
  return { ...manifest, ...overrides }
}

async function resolveOverrideEntry(entry) {
  if (entry?.cdnUrl) return entry
  if (!entry?.thglHref) return null
  const pageUrl = `https://crimsondesert.th.gl${entry.thglHref}`
  const response = await fetch(pageUrl, { signal: AbortSignal.timeout(90_000) })
  if (!response.ok) return null
  const html = await response.text()
  const iconFile = parseThglItemIconFileFromHtml(html)
  if (!iconFile) return null
  return {
    ...entry,
    iconFile,
    cdnUrl: `${THGL_ICON_CDN_BASE}/${iconFile}`,
    gameKey: iconFile.match(/^i(\d+)/)?.[1] ?? null,
  }
}

export async function applyThglItemIconsFromManifest(db, options = {}) {
  const rawManifest = await loadMergedIconManifest(options)
  if (Object.keys(rawManifest).length === 0) {
    return { skipped: true, reason: 'missing_manifest', before: auditMissingItemIcons(db) }
  }

  const manifest = { ...rawManifest }
  for (const [itemId, entry] of Object.entries(rawManifest)) {
    if (entry?.cdnUrl) continue
    const resolved = await resolveOverrideEntry(entry)
    if (resolved) manifest[itemId] = resolved
  }
  const before = auditMissingItemIcons(db)
  const update = db.prepare(`UPDATE items SET icon = ? WHERE id = ?`)
  let downloaded = 0
  let updated = 0
  let failed = []

  for (const [itemId, entry] of Object.entries(manifest)) {
    const current = db.prepare(`SELECT icon FROM items WHERE id = ?`).get(itemId)
    if (current?.icon?.trim() && !options.force) continue
    if (!entry?.cdnUrl) continue

    let rel = null
    const existing = current?.icon?.trim()
    if (existing && existsSync(fileURLToPath(new URL(`../../public/${existing}`, import.meta.url)))) {
      rel = existing.startsWith('icons/') ? existing : `icons/${existing}`
    } else {
      const got = await fetchUrlBytes(entry.cdnUrl, { timeoutMs: options.timeoutMs ?? 90_000 })
      if (!got.ok) {
        failed.push({ itemId, url: entry.cdnUrl, status: got.status, reason: got.reason })
        continue
      }
      rel = installIconBytes(got.bytes, { dryRun: options.dryRun })
      downloaded += 1
    }

    if (!options.dryRun && rel) {
      update.run(rel, itemId)
      updated += 1
    }
  }

  const after = options.dryRun ? before : auditMissingItemIcons(db)
  return { before, after, downloaded, updated, failed, failedCount: failed.length }
}