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
    return { itemId: null, reason: 'description_mismatch', candidateIds: hits }
  }
  return { itemId: null, reason: 'ambiguous', candidateIds: withDesc }
}