/**
 * Audit and resolve catalog item references stored in SQLite (sections, links, etc.).
 * Game itemKey → display name comes from data/scraped/crimsondb-item-keys.json (sourced from CrimsonDB public bundles).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { applyPetTrustFoodSections } from './petTrustSections.mjs'
const GAME_KEYS_PATH = fileURLToPath(
  new URL('../../data/scraped/crimsondb-item-keys.json', import.meta.url),
)

export const ITEM_PATH_CATEGORIES = new Set([
  'weapons',
  'armor',
  'materials',
  'consumables',
  'equipment',
  'miscellaneous',
  'food',
  'pets',
  'mounts',
])

export const ITEM_HREF_RE = /^\/([a-z_]+)\/([^/?#]+)$/
export const ITEM_NUMBER_TOKEN_RE = /^Item #(\d+)$/
export const EMBEDDED_ITEM_NUMBER_RE = /Item #(\d+)/g

/** th.gl / catalog path tail → items.id when stored href omits numeric suffix or spelling. */
export const HREF_SLUG_TO_ITEM_ID = new Map([
  ['honey', 'honey-10033'],
  ['red-seaweed', 'red-seaweed-1000642'],
  ['small-kuku-a-t-a-g', 'small-kuku-atag'],
])

/** Wrong cross-category boot links from restore — keyed by owning catalog item_id. */
export const SECTION_HREF_FIXES_BY_ITEM_ID = new Map([
  [
    'armor-fluttering-radiance-plate-boots',
    new Map([['/miscellaneous/fluttering-radiance-plate-boots', '/armor/armor-fluttering-radiance-plate-boots']]),
  ],
  [
    'miscellaneous-fluttering-radiance-plate-boots',
    new Map([['/armor/fluttering-radiance-plate-boots', '/miscellaneous/miscellaneous-fluttering-radiance-plate-boots']]),
  ],
])

export function loadGameItemKeys(path = GAME_KEYS_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'))
  return raw.items ?? raw
}

export function buildItemLookup(db) {
  const rows = db.prepare('SELECT id, name, category, icon FROM items').all()
  const itemsById = new Map(rows.map((row) => [row.id, row]))
  const itemIds = new Set(itemsById.keys())
  const byName = new Map()
  for (const row of rows) {
    const key = row.name.trim().toLowerCase()
    if (!byName.has(key)) byName.set(key, [])
    byName.get(key).push(row)
  }
  const baseSlugToIds = new Map()
  for (const id of itemIds) {
    const base = id.replace(/-\d+$/, '')
    if (!baseSlugToIds.has(base)) baseSlugToIds.set(base, [])
    baseSlugToIds.get(base).push(id)
  }
  return { itemsById, itemIds, byName, baseSlugToIds }
}

export function itemIdForName(name, byName) {
  const hits = byName.get(name.trim().toLowerCase())
  if (!hits?.length) return null
  const sorted = [...hits].sort((a, b) => {
    const ma = a.category === 'materials' ? 0 : 1
    const mb = b.category === 'materials' ? 0 : 1
    if (ma !== mb) return ma - mb
    return a.id.localeCompare(b.id)
  })
  return sorted[0].id
}

export function itemIdForGameKey(key, gameKeys, byName) {
  const entry = gameKeys[String(key)]
  if (!entry?.name) return null
  return itemIdForName(entry.name, byName)
}

export function itemHrefForId(itemId, itemsById) {
  const row = itemsById.get(itemId)
  if (!row) return null
  return `/${row.category}/${itemId}`
}

export function resolveHrefSlug(slug, { itemIds, baseSlugToIds }) {
  if (itemIds.has(slug)) return slug
  if (HREF_SLUG_TO_ITEM_ID.has(slug)) return HREF_SLUG_TO_ITEM_ID.get(slug)
  const viaBase = baseSlugToIds.get(slug)
  if (viaBase?.length === 1) return viaBase[0]
  return null
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function auditCatalogItemReferences(db) {
  const { itemsById, itemIds, byName, baseSlugToIds } = buildItemLookup(db)
  const issues = []

  const pushIssue = (issue) => {
    issues.push(issue)
  }

  const auditHref = (href, context) => {
    const match = href.match(ITEM_HREF_RE)
    if (!match || !ITEM_PATH_CATEGORIES.has(match[1])) return
    const slug = match[2]
    if (itemIds.has(slug)) return
    const resolved = resolveHrefSlug(slug, { itemIds, baseSlugToIds })
    if (resolved) {
      pushIssue({
        kind: 'href_slug_alias',
        ...context,
        href,
        slug,
        resolvedItemId: resolved,
      })
      return
    }
    pushIssue({
      kind: 'href_unresolved',
      ...context,
      href,
      slug,
    })
  }

  const auditItemToken = (token, context) => {
    const exact = token.match(ITEM_NUMBER_TOKEN_RE)
    if (exact) {
      pushIssue({
        kind: 'item_number_token',
        ...context,
        token,
        gameKey: exact[1],
      })
      return
    }
    for (const m of token.matchAll(EMBEDDED_ITEM_NUMBER_RE)) {
      pushIssue({
        kind: 'item_number_embedded',
        ...context,
        token,
        gameKey: m[1],
      })
    }
  }

  const walkJsonSkippingItemNumberTokens = (value, contextPrefix) => {
    if (value == null) return
    if (typeof value === 'string') {
      if (!ITEM_NUMBER_TOKEN_RE.test(value.trim())) {
        for (const m of value.matchAll(EMBEDDED_ITEM_NUMBER_RE)) {
          pushIssue({
            kind: 'item_number_embedded',
            where: contextPrefix,
            token: value,
            gameKey: m[1],
          })
        }
      }
      const hrefMatch = value.match(ITEM_HREF_RE)
      if (hrefMatch && ITEM_PATH_CATEGORIES.has(hrefMatch[1])) {
        auditHref(value, { where: contextPrefix })
      }
      return
    }
    if (Array.isArray(value)) {
      value.forEach((entry, index) => walkJsonSkippingItemNumberTokens(entry, `${contextPrefix}[${index}]`))
      return
    }
    if (typeof value === 'object') {
      if (typeof value.href === 'string') {
        auditHref(value.href, { where: `${contextPrefix}.href`, parentItemId: contextPrefix })
      }
      if (typeof value.text === 'string' && !ITEM_NUMBER_TOKEN_RE.test(value.text.trim())) {
        auditItemToken(value.text, { where: `${contextPrefix}.text` })
      }
      for (const [key, child] of Object.entries(value)) {
        if (key === 'href' || key === 'text') continue
        walkJsonSkippingItemNumberTokens(child, `${contextPrefix}.${key}`)
      }
    }
  }

  const walkJson = (value, contextPrefix) => {
    if (value == null) return
    if (typeof value === 'string') {
      auditItemToken(value, { where: contextPrefix })
      const hrefMatch = value.match(ITEM_HREF_RE)
      if (hrefMatch && ITEM_PATH_CATEGORIES.has(hrefMatch[1])) {
        auditHref(value, { where: contextPrefix })
      }
      return
    }
    if (Array.isArray(value)) {
      value.forEach((entry, index) => walkJson(entry, `${contextPrefix}[${index}]`,))
      return
    }
    if (typeof value === 'object') {
      if (typeof value.href === 'string') {
        auditHref(value.href, { where: `${contextPrefix}.href`, parentItemId: contextPrefix })
      }
      if (typeof value.text === 'string') auditItemToken(value.text, { where: `${contextPrefix}.text` })
      for (const [key, child] of Object.entries(value)) {
        if (key === 'href' || key === 'text') continue
        walkJson(child, `${contextPrefix}.${key}`)
      }
    }
  }

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all()
  for (const { name: table } of tables) {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all()
    const textCols = cols
      .map((c) => c.name)
      .filter(
        (name) =>
          /_json$/.test(name) ||
          name === 'alternatives_text' ||
          name === 'description' ||
          name === 'text' ||
          name === 'lines_json',
      )
    if (textCols.length === 0) continue
    const itemIdCol = cols.some((c) => c.name === 'item_id') ? 'item_id' : null
    const rows = db.prepare(`SELECT * FROM ${table}`).all()
    for (const row of rows) {
      const rowItemId = itemIdCol ? row[itemIdCol] : null
      const skipItemNumberInFoodTrustLines =
        table === 'item_sections' &&
        rowItemId?.startsWith('pet-') &&
        row.title === "Food's Trust Points"
      for (const col of textCols) {
        const raw = row[col]
        if (raw == null || raw === '') continue
        const where = `${table}.${col}`
        const context = { where, item_id: rowItemId ?? undefined, record_id: row.record_id ?? undefined }
        if (typeof raw === 'string' && (raw.startsWith('[') || raw.startsWith('{'))) {
          try {
            if (skipItemNumberInFoodTrustLines && col === 'lines_json') {
              walkJsonSkippingItemNumberTokens(JSON.parse(raw), where)
            } else {
              walkJson(JSON.parse(raw), where)
            }
          } catch {
            if (!skipItemNumberInFoodTrustLines || col !== 'lines_json') {
              auditItemToken(raw, context)
            }
          }
        } else if (typeof raw === 'string') {
          if (!skipItemNumberInFoodTrustLines || col !== 'lines_json') {
            auditItemToken(raw, context)
          }
        }
      }
    }
  }

  return { issues, itemsById, itemIds, byName, baseSlugToIds }
}

export function summarizeIssues(issues) {
  const byKind = {}
  const byWhere = {}
  for (const issue of issues) {
    byKind[issue.kind] = (byKind[issue.kind] ?? 0) + 1
    const bucket = issue.where?.split('.')[0] ?? 'unknown'
    byWhere[bucket] = (byWhere[bucket] ?? 0) + 1
  }
  return { total: issues.length, byKind, byWhere }
}

function fixHref(href, itemId, itemsById) {
  const canonical = itemHrefForId(itemId, itemsById)
  return canonical ?? href
}

function patchLinksJson(linksJson, itemId, itemsById, slugContext) {
  if (!linksJson) return { json: linksJson, changed: false }
  let links
  try {
    links = JSON.parse(linksJson)
  } catch {
    return { json: linksJson, changed: false }
  }
  if (!Array.isArray(links)) return { json: linksJson, changed: false }

  const perItemFixes = SECTION_HREF_FIXES_BY_ITEM_ID.get(itemId)
  let changed = false
  const next = links.map((entry) => {
    if (!entry || typeof entry !== 'object') return entry
    let href = entry.href
    if (typeof href !== 'string') return entry
    if (perItemFixes?.has(href)) {
      changed = true
      href = perItemFixes.get(href)
    }
    const match = href.match(ITEM_HREF_RE)
    if (match && ITEM_PATH_CATEGORIES.has(match[1])) {
      const slug = match[2]
      const resolved = resolveHrefSlug(slug, slugContext)
      if (resolved && resolved !== slug) {
        const fixed = fixHref(href, resolved, itemsById)
        if (fixed !== href) {
          changed = true
          href = fixed
        }
      }
    }
    if (href !== entry.href) return { ...entry, href }
    return entry
  })

  return { json: changed ? JSON.stringify(next) : linksJson, changed }
}

function patchLinesJson(linesJson, gameKeys, byName, itemsById) {
  if (!linesJson) return { json: linesJson, changed: false, addedLinks: [] }
  let lines
  try {
    lines = JSON.parse(linesJson)
  } catch {
    return { json: linesJson, changed: false, addedLinks: [] }
  }
  if (!Array.isArray(lines)) return { json: linesJson, changed: false, addedLinks: [] }

  let changed = false
  const addedLinks = []
  const next = lines.map((entry) => {
    const str = String(entry)
    const m = str.match(ITEM_NUMBER_TOKEN_RE)
    if (!m) return entry
    const itemId = itemIdForGameKey(m[1], gameKeys, byName)
    const gameName = gameKeys[m[1]]?.name
    if (!itemId || !gameName) return entry
    changed = true
    return itemsById.get(itemId)?.name ?? gameName
  })

  if (!changed) return { json: linesJson, changed: false, addedLinks: [] }

  for (let i = 0; i < next.length - 1; i += 1) {
    const name = String(next[i] ?? '')
    const bonus = String(next[i + 1] ?? '')
    if (!name || !/^\+\d+$/.test(bonus)) continue
    if (ITEM_NUMBER_TOKEN_RE.test(name)) continue
    const itemId = itemIdForName(name, byName)
    if (!itemId) continue
    const href = itemHrefForId(itemId, itemsById)
    if (!href) continue
    addedLinks.push({ text: `${name}${bonus}`, href })
  }

  return { json: JSON.stringify(next), changed: true, addedLinks }
}

/**
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function applyCatalogItemIntegrity(db, options = {}) {
  const gameKeys = loadGameItemKeys(options.gameKeysPath)
  const { itemsById, itemIds, byName, baseSlugToIds } = buildItemLookup(db)
  const slugContext = { itemIds, baseSlugToIds }
  const before = auditCatalogItemReferences(db)

  if (!options.skipPetTrust) {
    applyPetTrustFoodSections(db, options)
  }

  const updateSection = db.prepare(
    `UPDATE item_sections SET lines_json = ?, links_json = ? WHERE record_id = ? AND position = ?`,
  )

  let sectionUpdates = 0
  const sections = db
    .prepare(`SELECT record_id, position, item_id, lines_json, links_json FROM item_sections`)
    .all()

  for (const row of sections) {
    const linesPatch = patchLinesJson(row.lines_json, gameKeys, byName, itemsById)
    const linksPatch = patchLinksJson(row.links_json, row.item_id, itemsById, slugContext)

    let linksJson = linksPatch.json
    if (linesPatch.addedLinks.length > 0) {
      let links = []
      try {
        links = linksPatch.json ? JSON.parse(linksPatch.json) : []
      } catch {
        links = []
      }
      if (!Array.isArray(links)) links = []
      const existing = new Set(links.map((l) => (typeof l === 'object' ? l.text : String(l))))
      for (const link of linesPatch.addedLinks) {
        if (!existing.has(link.text)) {
          links.push(link)
          existing.add(link.text)
        }
      }
      linksJson = JSON.stringify(links)
    }

    if (linesPatch.changed || linksPatch.changed || linksJson !== row.links_json) {
      if (!options.dryRun) {
        updateSection.run(linesPatch.json ?? row.lines_json, linksJson, row.record_id, row.position)
      }
      sectionUpdates += 1
    }
  }

  const after = options.dryRun ? before : auditCatalogItemReferences(db)
  return {
    before: summarizeIssues(before.issues),
    after: summarizeIssues(after.issues),
    unresolvedAfter: after.issues,
    sectionUpdates,
  }
}