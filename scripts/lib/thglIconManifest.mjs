import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  fetchUrlBytes,
  parseThglItemIconFileFromHtml,
  thglCdnUrlForGameKey,
  THGL_ICON_CDN_BASE,
} from './iconAsset.mjs'

const MANIFEST_PATH = fileURLToPath(
  new URL('../../data/scraped/thgl-item-icon-manifest.json', import.meta.url),
)
const THGL_PRICES_PATH = fileURLToPath(
  new URL('../../data/scraped/thgl-prices.jsonl', import.meta.url),
)
const THGL_INDEX_PATH = fileURLToPath(
  new URL('../../data/scraped/thgl-item-index.json', import.meta.url),
)
const GAMING_TOOLS_SLUGS_PATH = fileURLToPath(
  new URL('../../data/scraped/gaming-tools-sell-prices.json', import.meta.url),
)
const EXTERNAL_PRICE_REPORT_PATH = fileURLToPath(
  new URL('../../data/scraped/external-price-merge-report.json', import.meta.url),
)
const GAME_KEYS_PATH = fileURLToPath(
  new URL('../../data/scraped/crimsondb-item-keys.json', import.meta.url),
)

function normalizeName(name) {
  return (name ?? '')
    .replace(/\s+#$/u, '')
    .replace(/\s*\(tier\s*\d+\)\s*/gi, '')
    .replace(/\s+tier\s*\d+\s*/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

function addPageRow(byName, row) {
  if (!row?.href || !row?.name) return
  const key = normalizeName(row.name)
  if (!key) return
  const list = byName.get(key) ?? []
  list.push({ name: row.name, href: row.href, category: row.category ?? null })
  byName.set(key, list)
}

export function loadThglVendorHrefByItemName(options = {}) {
  const path = fileURLToPath(
    new URL('../../data/scraped/thgl-vendor-stock.jsonl', import.meta.url),
  )
  const byName = new Map()
  for (const line of readFileSync(options.vendorStockPath ?? path, 'utf8').split('\n')) {
    if (!line.trim()) continue
    const row = JSON.parse(line)
    for (const entry of row.rows ?? []) {
      if (!entry.itemName || !entry.itemHref) continue
      const key = normalizeName(entry.itemName)
      if (!byName.has(key)) byName.set(key, entry.itemHref)
    }
  }
  return byName
}

export function loadThglPagesByName(options = {}) {
  const byName = new Map()
  const lines = readFileSync(options.thglPricesPath ?? THGL_PRICES_PATH, 'utf8').split('\n')
  for (const line of lines) {
    if (!line.trim()) continue
    addPageRow(byName, JSON.parse(line))
  }
  const index = JSON.parse(readFileSync(options.thglIndexPath ?? THGL_INDEX_PATH, 'utf8'))
  for (const row of index) {
    addPageRow(byName, row)
  }
  return byName
}

/** @deprecated */
export function loadThglPricesByName(path = THGL_PRICES_PATH) {
  return loadThglPagesByName({ thglPricesPath: path })
}

export function loadThglHrefByGamingToolsSlug(options = {}) {
  const index = JSON.parse(readFileSync(options.thglIndexPath ?? THGL_INDEX_PATH, 'utf8'))
  const bySlug = new Map()
  for (const row of index) {
    const slug = row.href?.match(/\/item_([^/?#]+)/)?.[1]
    if (slug && row.href) bySlug.set(slug, row.href)
  }
  return bySlug
}

export function loadGamingToolsHrefByItemId(path = EXTERNAL_PRICE_REPORT_PATH, options = {}) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  const list = raw.addedGamingToolsSell ?? raw.mergedSellQuotes ?? raw.sellQuotes ?? []
  const hrefByGtSlug = loadThglHrefByGamingToolsSlug(options)
  const byItemId = new Map()
  if (!Array.isArray(list)) return byItemId
  for (const row of list) {
    const itemId = row.itemId
    const source = row.source ?? ''
    const tail = source.match(/\/items\/([^/?#]+)/)?.[1]
    if (!itemId || !tail) continue
    byItemId.set(itemId, hrefByGtSlug.get(tail) ?? `/db/equipment/item_${tail}`)
  }
  return byItemId
}

export function loadGamingToolsSlugByCatalogId(path = GAMING_TOOLS_SLUGS_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  const byCatalogId = new Map()
  for (const row of raw) {
    if (!row.slug || !row.name) continue
    const catalogish = row.slug.replace(/_/g, '-').toLowerCase()
    byCatalogId.set(catalogish, row.slug)
  }
  return byCatalogId
}

/** Candidate th.gl page rows for a catalog item. */
export function thglPageCandidatesForItem(item, byName) {
  const names = new Set([item.name])
  const normalized = normalizeName(item.name)
  for (const [key, rows] of byName.entries()) {
    if (key === normalized || key.startsWith(`${normalized} `) || normalized.startsWith(`${key} `)) {
      for (const row of rows) names.add(row.name)
    }
  }
  if (/pack-\d+$/u.test(item.id)) {
    names.add(item.name.replace(/\s+pack$/iu, "'s Pack"))
  }
  const rows = []
  const seen = new Set()
  for (const name of names) {
    for (const row of byName.get(normalizeName(name)) ?? []) {
      if (seen.has(row.href)) continue
      seen.add(row.href)
      rows.push(row)
    }
  }
  if (rows.length > 0) return rows
  for (const [key, list] of byName.entries()) {
    if (key.includes(normalized) || normalized.includes(key)) {
      for (const row of list) {
        if (seen.has(row.href)) continue
        seen.add(row.href)
        rows.push(row)
      }
    }
  }
  return rows
}

export function loadGameKeyBySlug(path = GAME_KEYS_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  const items = raw.items ?? raw
  const bySlug = new Map()
  for (const entry of Object.values(items)) {
    if (entry.slug) bySlug.set(entry.slug, entry.key ?? entry.itemKey)
  }
  return bySlug
}

export function loadIconManifest(path = MANIFEST_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return raw.entries ?? raw
}

async function iconFromThglHref(href, fetchHtml) {
  const pageUrl = `https://crimsondesert.th.gl${href}`
  const response = await fetchHtml(pageUrl, { signal: AbortSignal.timeout(60_000) })
  if (!response.ok) return { ok: false, reason: `thgl_http_${response.status}`, thglHref: href }
  const html = await response.text()
  const iconFile = parseThglItemIconFileFromHtml(html)
  if (!iconFile) return { ok: false, reason: 'no_icon_in_html', thglHref: href }
  const cdnUrl = `${THGL_ICON_CDN_BASE}/${iconFile}`
  const got = await fetchUrlBytes(cdnUrl)
  if (!got.ok) return { ok: false, reason: `cdn_${got.status ?? got.reason}`, thglHref: href, iconFile }
  return {
    ok: true,
    thglHref: href,
    iconFile,
    cdnUrl,
    gameKey: iconFile.match(/^i(\d+)/)?.[1] ?? null,
  }
}

export async function resolveThglIconForItem(item, ctx) {
  const { byName, bySlug, gamingToolsByCatalogId, gamingToolsHrefByItemId, fetchHtml = globalThis.fetch } =
    ctx
  const suffixGameKey = item.id.match(/-(\d{6,})$/u)?.[1] ?? null
  if (suffixGameKey) {
    const url = thglCdnUrlForGameKey(suffixGameKey)
    const got = await fetchUrlBytes(url)
    if (got.ok) {
      return {
        source: 'catalog_id_suffix_game_key',
        gameKey: suffixGameKey,
        cdnUrl: url,
        iconFile: `i${suffixGameKey}.webp`,
      }
    }
  }

  const vendorHref = ctx.vendorHrefByName?.get(normalizeName(item.name))
  if (vendorHref) {
    try {
      const resolved = await iconFromThglHref(vendorHref, fetchHtml)
      if (resolved.ok) {
        return { source: 'thgl_vendor_stock', ...resolved }
      }
    } catch {
      /* noop */
    }
  }

  const slugCandidates = [
    item.id,
    item.id.replace(/-\d+$/u, ''),
    item.id.replace(/-\d{6,}$/u, ''),
  ]
  for (const slug of slugCandidates) {
    const gameKey = bySlug.get(slug)
    if (!gameKey) continue
    const url = thglCdnUrlForGameKey(gameKey)
    const head = await fetchUrlBytes(url)
    if (head.ok) {
      return { source: 'crimsondb_game_key', gameKey, cdnUrl: url, iconFile: `i${gameKey}.webp` }
    }
  }

  const pages = thglPageCandidatesForItem(item, byName)
  for (const page of pages) {
    try {
      const resolved = await iconFromThglHref(page.href, fetchHtml)
      if (resolved.ok) {
        return { source: 'thgl_page_html', ...resolved }
      }
    } catch (error) {
      return { source: null, reason: `thgl_fetch_${error?.message ?? 'failed'}`, thglHref: page.href }
    }
  }

  const hrefFromReport = gamingToolsHrefByItemId?.get(item.id)
  const hrefCandidates = []
  if (hrefFromReport) hrefCandidates.push(hrefFromReport)
  const gtSlug = gamingToolsByCatalogId?.get(item.id.replace(/-\d+$/u, ''))
  if (gtSlug) hrefCandidates.push(`/db/equipment/item_${gtSlug}`)

  for (const href of hrefCandidates) {
    try {
      const resolved = await iconFromThglHref(href, fetchHtml)
      if (resolved.ok) {
        return { source: 'gaming_tools_href', ...resolved }
      }
    } catch {
      /* try next */
    }
  }

  for (const slugRow of dbSlugHrefForItem(item)) {
    try {
      const resolved = await iconFromThglHref(slugRow, fetchHtml)
      if (resolved.ok) {
        return { source: 'catalog_slug_guess', ...resolved }
      }
    } catch {
      /* try next */
    }
  }

  return { source: null, reason: pages.length === 0 ? 'no_thgl_page' : 'no_icon_resolved' }
}

function dbSlugHrefForItem(item) {
  const sections = []
  const categoryMap = {
    armor: 'equipment',
    consumables: 'consumables',
    materials: 'materials',
    miscellaneous: ['miscellaneous', 'documents'],
    tools: 'equipment',
  }
  const mapped = categoryMap[item.category]
  if (Array.isArray(mapped)) sections.push(...mapped)
  else if (mapped) sections.push(mapped)
  const tail = item.id.replace(/-\d+$/u, '').replace(/-/g, '_')
  return sections.map((section) => `/db/${section}/item_${tail}`)
}

/**
 * Build manifest for catalog items missing icons (or all when options.all).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export async function buildThglIconManifest(db, options = {}) {
  const byName = loadThglPagesByName(options)
  const bySlug = loadGameKeyBySlug(options.gameKeysPath)
  const gamingToolsByCatalogId = loadGamingToolsSlugByCatalogId(options.gamingToolsPath)
  const gamingToolsHrefByItemId = loadGamingToolsHrefByItemId(options.externalPriceReportPath)
  const vendorHrefByName = loadThglVendorHrefByItemName(options)
  const ctx = {
    byName,
    bySlug,
    gamingToolsByCatalogId,
    gamingToolsHrefByItemId,
    vendorHrefByName,
    fetchHtml: options.fetchHtml ?? globalThis.fetch,
  }

  const sql = options.all
    ? `SELECT id, name, category, icon FROM items ORDER BY id`
    : `SELECT id, name, category, icon FROM items WHERE icon IS NULL OR TRIM(icon) = '' ORDER BY id`

  const rows = db.prepare(sql).all()
  const manifestPath = options.outPath ?? MANIFEST_PATH
  let entries = {}
  let priorUnresolved = []
  if (!options.dryRun && options.writePath !== false && existsSync(manifestPath)) {
    try {
      const prior = JSON.parse(readFileSync(manifestPath, 'utf8'))
      entries = { ...(prior.entries ?? {}) }
      priorUnresolved = prior.unresolved ?? []
    } catch {
      /* rebuild fresh */
    }
  }
  const unresolved = []

  for (const row of rows) {
    if (entries[row.id]?.cdnUrl && !options.force) continue
    if (!options.all && row.icon?.trim()) continue
    const resolved = await resolveThglIconForItem(row, ctx)
    if (resolved.cdnUrl) {
      entries[row.id] = {
        itemId: row.id,
        name: row.name,
        category: row.category,
        cdnUrl: resolved.cdnUrl,
        iconFile: resolved.iconFile,
        gameKey: resolved.gameKey ?? null,
        source: resolved.source,
        thglHref: resolved.thglHref ?? null,
      }
    } else {
      unresolved.push({
        itemId: row.id,
        name: row.name,
        category: row.category,
        ...resolved,
      })
    }
    if (options.limit && Object.keys(entries).length + unresolved.length >= options.limit) break
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    thglCdnBase: THGL_ICON_CDN_BASE,
    entryCount: Object.keys(entries).length,
    unresolvedCount: unresolved.length,
    entries,
    unresolved,
  }

  if (!options.dryRun && options.writePath !== false) {
    writeFileSync(options.outPath ?? MANIFEST_PATH, JSON.stringify(payload, null, 2))
  }

  return payload
}