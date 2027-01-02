/**
 * Fill missing core item fields from item_source_records (catalog_2 preferred).
 * @param {import('node:sqlite').DatabaseSync} db
 */
export function applyCoreFieldsFromSource(db, options = {}) {
  const rows = db.prepare(`SELECT id, name, category, rarity, tier, description, summary FROM items`).all()
  const sourceStmt = db.prepare(
    `SELECT collection, name, category, rarity, tier, description
     FROM item_source_records WHERE item_id = ? ORDER BY CASE collection WHEN 'catalog_2' THEN 0 WHEN 'catalog_1' THEN 1 ELSE 2 END`,
  )
  const update = db.prepare(
    `UPDATE items SET name = ?, category = ?, rarity = ?, tier = ?, description = ?, summary = ? WHERE id = ?`,
  )
  let updated = 0
  for (const row of rows) {
    const sources = sourceStmt.all(row.id)
    const source = sources.find((s) => s.name || s.category) ?? sources[0]
    if (!source) continue
    const name = row.name?.trim() || source.name?.trim()
    const category = row.category?.trim() || source.category?.trim()
    const rarity = row.rarity?.trim() || source.rarity?.trim() || row.rarity
    const tier = row.tier?.trim() || source.tier?.trim() || row.tier
    const description = row.description?.trim() || source.description?.trim() || row.description
    const summary = row.summary?.trim() || description?.slice(0, 240) || row.summary
    if (
      name === row.name &&
      category === row.category &&
      rarity === row.rarity &&
      tier === row.tier &&
      description === row.description &&
      summary === row.summary
    ) {
      continue
    }
    if (!options.dryRun) {
      update.run(
        name ?? row.name,
        category ?? row.category,
        rarity ?? null,
        tier ?? null,
        description ?? '',
        summary ?? '',
        row.id,
      )
    }
    updated += 1
  }
  return { coreFieldUpdates: updated }
}