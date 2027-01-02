/**
 * One-off / refresh helper: resolve icons for rows still missing icons via Playwright network capture on th.gl.
 * Merges results into data/scraped/thgl-item-icon-manifest.json (not run in CI build).
 */
import { chromium } from 'playwright'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { THGL_ICON_CDN_BASE } from './lib/iconAsset.mjs'
import {
  loadThglPagesByName,
  loadThglVendorHrefByItemName,
  resolveThglIconForItem,
  loadGameKeyBySlug,
  loadGamingToolsHrefByItemId,
  loadGamingToolsSlugByCatalogId,
} from './lib/thglIconManifest.mjs'

const MANIFEST_PATH = fileURLToPath(
  new URL('../data/scraped/thgl-item-icon-manifest.json', import.meta.url),
)
const dbPath =
  process.env.CATALOG_DB ??
  fileURLToPath(new URL('../public/data/crimson-desert-items.sqlite', import.meta.url))

function pickMainIconUrl(urls) {
  const keys = urls
    .map((url) => {
      const file = url.match(/\/(i\d+(?:\.[0-9a-f]+)?\.webp)$/i)?.[1]
      const key = Number(file?.match(/^i(\d+)/)?.[1] ?? 0)
      return { url, key, file }
    })
    .filter((row) => row.key >= 1000)
  keys.sort((a, b) => b.key - a.key)
  return keys[0] ?? null
}

async function iconFromPlaywright(page, href) {
  const icons = []
  const handler = (res) => {
    const u = res.url()
    if (res.status() === 200 && u.includes(`${THGL_ICON_CDN_BASE}/i`) && u.endsWith('.webp')) {
      icons.push(u)
    }
  }
  page.on('response', handler)
  try {
    await page.goto(`https://crimsondesert.th.gl${href}`, {
      waitUntil: 'networkidle',
      timeout: 120_000,
    })
    await page.waitForTimeout(1500)
  } finally {
    page.off('response', handler)
  }
  const picked = pickMainIconUrl([...new Set(icons)])
  if (!picked) return null
  return {
    cdnUrl: picked.url,
    iconFile: picked.file,
    gameKey: String(picked.key),
    thglHref: href,
    source: 'thgl_playwright_network',
  }
}

const db = new DatabaseSync(dbPath)
const rows = db
  .prepare(
    `SELECT id, name, category FROM items WHERE icon IS NULL OR TRIM(icon) = '' ORDER BY id`,
  )
  .all()

const ctx = {
  byName: loadThglPagesByName(),
  bySlug: loadGameKeyBySlug(),
  gamingToolsByCatalogId: loadGamingToolsSlugByCatalogId(),
  gamingToolsHrefByItemId: loadGamingToolsHrefByItemId(),
  vendorHrefByName: loadThglVendorHrefByItemName(),
  fetchHtml: globalThis.fetch,
}

const manifest = JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
let entries = { ...manifest.entries }
const browser = await chromium.launch({ headless: true })
const page = await browser.newPage()

for (const row of rows) {
  if (entries[row.id]?.cdnUrl) continue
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
    continue
  }
  const hrefs = []
  if (resolved.thglHref) hrefs.push(resolved.thglHref)
  for (const pageRow of ctx.byName.get(row.name.toLowerCase().replace(/\s+#$/u, '').trim()) ?? []) {
    hrefs.push(pageRow.href)
  }
  const vendor = ctx.vendorHrefByName.get(
    row.name
      .toLowerCase()
      .replace(/\s+#$/u, '')
      .trim(),
  )
  if (vendor) hrefs.push(vendor)
  const seen = new Set()
  for (const href of hrefs) {
    if (!href || seen.has(href)) continue
    seen.add(href)
    const got = await iconFromPlaywright(page, href)
    if (got) {
      entries[row.id] = { itemId: row.id, name: row.name, category: row.category, ...got }
      break
    }
  }
}

await browser.close()

const payload = {
  ...manifest,
  generatedAt: new Date().toISOString(),
  entries,
  entryCount: Object.keys(entries).length,
}
writeFileSync(MANIFEST_PATH, JSON.stringify(payload, null, 2))
console.log(
  JSON.stringify(
    {
      entryCount: payload.entryCount,
      stillMissing: rows.filter((r) => !entries[r.id]?.cdnUrl).length,
    },
    null,
    2,
  ),
)