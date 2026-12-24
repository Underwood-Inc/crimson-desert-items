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
  return false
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

export function itemIdFromThglHref(href, itemsById) {
  if (!href) return null
  const tail = href.match(/\/item_([^/?#]+)$/)?.[1]
  if (!tail) return null
  const kebab = tail.replace(/_/g, '-').toLowerCase()
  if (itemsById.has(kebab)) return kebab
  return null
}

export function resolveItemIdForVendorStock(row, ctx) {
  const href = row.itemHref ?? null
  if (href && ctx.hrefToItemIdFromPages.has(href)) {
    return { itemId: ctx.hrefToItemIdFromPages.get(href) ?? null, reason: 'scraped_page' }
  }
  if (href) {
    const fromSlug = itemIdFromThglHref(href, ctx.itemsById)
    if (fromSlug) return { itemId: fromSlug, reason: 'href_slug' }
  }
  const indexEntry = href ? ctx.indexByHref.get(href) : null
  const name = (indexEntry?.name ?? row.itemName ?? '').trim()
  if (!name) return { itemId: null, reason: 'unmatched' }
  const descriptionLead = href ? (ctx.descriptionByHref.get(href) ?? null) : null
  if (descriptionLead || indexEntry) {
    const resolved = resolveItemForThglPage(
      { name, href: href ?? '', descriptionLead: descriptionLead ?? '' },
      ctx.byName,
      ctx.itemsById,
    )
    if (resolved.itemId) return { itemId: resolved.itemId, reason: 'description_or_name' }
    if (resolved.reason === 'description_mismatch') {
      const nameHits = ctx.byName.get(name.toLowerCase()) ?? []
      if (nameHits.length === 1) {
        return { itemId: nameHits[0] ?? null, reason: 'unique_name' }
      }
      const catHits = filterHitsByHrefCategory(nameHits, href ?? '', ctx.itemsById)
      if (catHits.length === 1) {
        return { itemId: catHits[0] ?? null, reason: 'href_category' }
      }
      return { itemId: null, reason: 'description_mismatch' }
    }
    if (resolved.reason === 'ambiguous') {
      return { itemId: null, reason: 'ambiguous' }
    }
  }
  const hits = ctx.byName.get(name.toLowerCase()) ?? []
  if (hits.length === 1) {
    const item = ctx.itemsById.get(hits[0])
    if (descriptionLead && item?.description && !descriptionsMatch(item.description, descriptionLead)) {
      return { itemId: null, reason: 'description_mismatch' }
    }
    return { itemId: hits[0] ?? null, reason: 'unique_name' }
  }
  return { itemId: null, reason: hits.length === 0 ? 'unmatched' : 'ambiguous' }
}

export function resolveItemForThglPage(page, byName, itemsById) {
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
    if (hits.length === 1) {
      return { itemId: hits[0] ?? null, reason: 'unique_name' }
    }
    const fromSlug = page.href ? itemIdFromThglHref(page.href, itemsById) : null
    if (fromSlug && hits.includes(fromSlug)) {
      return { itemId: fromSlug, reason: 'href_slug' }
    }
    const catHits = filterHitsByHrefCategory(hits, page.href, itemsById)
    if (catHits.length === 1) {
      return { itemId: catHits[0] ?? null, reason: 'href_category' }
    }
    return { itemId: null, reason: 'description_mismatch', candidateIds: hits }
  }
  const catHits = filterHitsByHrefCategory(withDesc, page.href, itemsById)
  if (catHits.length === 1) {
    return { itemId: catHits[0] ?? null, reason: 'href_category' }
  }
  return { itemId: null, reason: 'ambiguous', candidateIds: withDesc }
}