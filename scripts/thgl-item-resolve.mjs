/**
 * Match a th.gl item page to a catalog item_id using name + description lead.
 * @param {{ name: string, descriptionLead?: string | null }} page
 * @param {Map<string, string[]>} byName lowercased name -> item ids
 * @param {Map<string, { description: string | null }>} itemsById
 */
export function normalizeDescription(text) {
  return (text ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
}

export function descriptionsMatch(catalogDescription, pageDescription) {
  const catalog = normalizeDescription(catalogDescription)
  const page = normalizeDescription(pageDescription)
  if (!catalog || !page) return true
  if (catalog === page) return true
  const short = Math.min(72, catalog.length, page.length)
  if (short >= 24 && catalog.slice(0, short) === page.slice(0, short)) return true
  // th.gl descriptionLead is often the catalog body without the leading flavor sentence.
  const minContained = 20
  if (page.length >= minContained && catalog.includes(page)) return true
  if (catalog.length >= minContained && page.includes(catalog)) return true
  return false
}

const SHARED_SUBSTRING_MIN = 24

/** Longest common substring (≥ minLen) when unique catalog name matches; rejects unrelated texts (e.g. material vs trade Honey). */
export function longestSharedDescriptionSubstring(catalogDescription, pageDescription, minLen = SHARED_SUBSTRING_MIN) {
  const catalog = normalizeDescription(catalogDescription)
  const page = normalizeDescription(pageDescription)
  if (!catalog || !page) return 0
  const shorter = catalog.length <= page.length ? catalog : page
  const longer = catalog.length <= page.length ? page : catalog
  const cap = Math.min(shorter.length, 160)
  for (let len = cap; len >= minLen; len--) {
    for (let i = 0; i + len <= shorter.length; i++) {
      if (longer.includes(shorter.slice(i, i + len))) return len
    }
  }
  return 0
}

export function descriptionsSubstantiallyRelated(catalogDescription, pageDescription) {
  if (descriptionsMatch(catalogDescription, pageDescription)) return true
  const catalog = normalizeDescription(catalogDescription)
  const page = normalizeDescription(pageDescription)
  if (!catalog || !page) return true
  return longestSharedDescriptionSubstring(catalog, page) >= SHARED_SUBSTRING_MIN
}

/**
 * Map vendor-stock row to catalog item_id using item href, scraped descriptions, or unique name.
 * @param {{ itemHref?: string | null, itemName?: string }} row
 * @param {{
 *   indexByHref: Map<string, { name: string, href: string }>,
 *   hrefToItemIdFromPages: Map<string, string>,
 *   descriptionByHref: Map<string, string>,
 *   byName: Map<string, string[]>,
 *   itemsById: Map<string, { description: string | null }>,
 * }} ctx
 */
export function categoryFromThglHref(href) {
  const match = href?.match(/^\/db\/([^/]+)\//)
  return match?.[1] ?? null
}

function filterHitsByHrefCategory(hits, href, itemsById) {
  const hrefCategory = categoryFromThglHref(href)
  if (!hrefCategory || hits.length === 0) return hits
  const filtered = hits.filter((id) => {
    const category = itemsById.get(id)?.category
    return category && category.toLowerCase() === hrefCategory.toLowerCase()
  })
  return filtered.length > 0 ? filtered : hits
}

/** Full th.gl item href → catalog id when slug or unique-name resolution would be wrong. */
const HREF_ITEM_ID = new Map([
  ['/db/consumables/item_jerky', 'fine-jerky'],
  ['/db/consumables/item_jerky_pieces', 'jerky'],
  ['/db/miscellaneous/item_inventory_expansion_1', 'small-bag-6001'],
  ['/db/miscellaneous/item_collection_prop_tool_0002', 'pot-1001153'],
])

/** th.gl hrefs that must not merge via slug or generic name (different item, same label). */
const HREF_BLOCKLIST = new Set(['/db/miscellaneous/item_collection_prop_bowl_0026'])

/** th.gl href tail → catalog item_id when slug/name differ (merge only; stored text unchanged). */
const HREF_TAIL_ALIASES = new Map([
  ['inventory_expansion_1', 'small-bag-6001'],
  ['meat_i', 'lean-meat'],
  ['meat_iv', 'marbled-meat'],
  ['bear_bile', 'bears-gallbladder'],
])

/** Vendor-stock href → catalog id when page scrape rejects description but stock row is authoritative. */
const VENDOR_STOCK_HREF_ITEM_ID = new Map([
  ['/db/materials/item_honey', 'honey-10033'],
  ['/db/miscellaneous/item_trade_sulfur_02', 'brimstone-1000538'],
  ['/db/equipment/item_demian_fabric_cloak_i', 'light-of-the-battlefield-cloth-cloak'],
  ['/db/equipment/item_legendary_abyss_onehandcannon', 'sior-blaster'],
  ['/db/equipment/item_awaken_caliburn_twohandsword', 'twisted-verdict'],
  ['/db/consumables/item_pan_fried_meat_grain_pancake_medium', 'filling-meat-soup'],
])

export function itemIdFromThglHref(href, itemsById) {
  if (!href) return null
  if (HREF_BLOCKLIST.has(href)) return null
  const fromFull = HREF_ITEM_ID.get(href)
  if (fromFull && itemsById.has(fromFull)) return fromFull
  const tail = href.match(/\/item_([^/?#]+)$/)?.[1]
  if (!tail) return null
  const alias = HREF_TAIL_ALIASES.get(tail)
  if (alias && itemsById.has(alias)) return alias
  const kebab = tail.replace(/_/g, '-').toLowerCase()
  if (itemsById.has(kebab)) return kebab
  return null
}

export function resolveItemIdForVendorStock(row, ctx) {
  const href = row.itemHref ?? null
  if (href && ctx.hrefToItemIdFromPages.has(href)) {
    return { itemId: ctx.hrefToItemIdFromPages.get(href) ?? null, reason: 'scraped_page' }
  }
  if (href && HREF_BLOCKLIST.has(href)) {
    return { itemId: null, reason: 'unmatched' }
  }
  const indexEntry = href ? ctx.indexByHref.get(href) : null
  const name = (indexEntry?.name ?? row.itemName ?? '').replace(/\s+#$/u, '').trim()
  if (!name) return { itemId: null, reason: 'unmatched' }
  if (href) {
    const mappedStock = VENDOR_STOCK_HREF_ITEM_ID.get(href)
    if (mappedStock && ctx.itemsById.has(mappedStock)) {
      return { itemId: mappedStock, reason: 'vendor_stock_href' }
    }
    const indexNorm = indexEntry?.name.replace(/\s+#$/u, '').trim().toLowerCase()
    if (indexNorm && indexNorm === name.toLowerCase()) {
      const fromSlug = itemIdFromThglHref(href, ctx.itemsById)
      if (fromSlug) return { itemId: fromSlug, reason: 'vendor_stock_href' }
    }
  }
  const descriptionLead = href ? (ctx.descriptionByHref.get(href) ?? null) : null
  if (descriptionLead || indexEntry || name) {
    const resolved = resolveItemForThglPage(
      { name, href: href ?? '', descriptionLead: descriptionLead ?? '' },
      ctx.byName,
      ctx.itemsById,
      { thglPagesByName: ctx.thglPagesByName },
    )
    if (resolved.itemId) return { itemId: resolved.itemId, reason: 'description_or_name' }
    if (resolved.reason === 'description_mismatch') {
      const hits = ctx.byName.get(name.toLowerCase()) ?? []
      if (hits.length === 1) {
        return { itemId: hits[0] ?? null, reason: 'vendor_stock_unique_name' }
      }
      return { itemId: null, reason: 'description_mismatch' }
    }
    if (resolved.reason === 'ambiguous') {
      return { itemId: null, reason: 'ambiguous' }
    }
  }
  if (href) {
    const fromSlug = itemIdFromThglHref(href, ctx.itemsById)
    if (fromSlug) return { itemId: fromSlug, reason: 'href_slug' }
  }
  const hits = ctx.byName.get(name.toLowerCase()) ?? []
  if (hits.length === 1) {
    const item = ctx.itemsById.get(hits[0])
    if (
      descriptionLead &&
      item?.description &&
      !descriptionsSubstantiallyRelated(item.description, descriptionLead)
    ) {
      return { itemId: null, reason: 'description_mismatch' }
    }
    return { itemId: hits[0] ?? null, reason: 'unique_name' }
  }
  return { itemId: null, reason: hits.length === 0 ? 'unmatched' : 'ambiguous' }
}

function anotherThglPageMatchesCatalog(page, catalogDescription, thglPagesByName) {
  const siblings = thglPagesByName?.get(page.name.trim().toLowerCase()) ?? []
  if (siblings.length <= 1) return false
  for (const sibling of siblings) {
    if (sibling.href === page.href) continue
    if (descriptionsMatch(catalogDescription, sibling.descriptionLead ?? '')) return true
  }
  return false
}

export function resolveItemForThglPage(page, byName, itemsById, options = {}) {
  const { thglPagesByName } = options
  const hits = byName.get(page.name.trim().toLowerCase()) ?? []
  if (hits.length === 0) {
    return { itemId: null, reason: 'unmatched' }
  }
  const lead = page.descriptionLead ?? ''
  const withDesc = hits.filter((id) => {
    const item = itemsById.get(id)
    if (!item?.description || !lead) return true
    return descriptionsMatch(item.description, lead)
  })
  if (withDesc.length === 1) {
    return { itemId: withDesc[0] ?? null, reason: 'resolved' }
  }
  if (withDesc.length === 0) {
    const fromSlug = page.href ? itemIdFromThglHref(page.href, itemsById) : null
    if (fromSlug && hits.includes(fromSlug)) {
      return { itemId: fromSlug, reason: 'href_slug' }
    }
    if (hits.length === 1) {
      const onlyId = hits[0]
      const item = itemsById.get(onlyId)
      if (
        item?.description &&
        lead &&
        !descriptionsMatch(item.description, lead) &&
        anotherThglPageMatchesCatalog(page, item.description, thglPagesByName)
      ) {
        return { itemId: null, reason: 'description_mismatch', candidateIds: hits }
      }
      return { itemId: onlyId ?? null, reason: 'unique_name' }
    }
    return { itemId: null, reason: 'description_mismatch', candidateIds: hits }
  }
  const catHits = filterHitsByHrefCategory(withDesc, page.href, itemsById)
  if (catHits.length === 1) {
    return { itemId: catHits[0] ?? null, reason: 'href_category' }
  }
  return { itemId: null, reason: 'ambiguous', candidateIds: withDesc }
}