/**
 * Vendor-stock copper overrides verified on crimsondesert.th.gl item pages
 * (when vendor-stock.jsonl disagrees with the item's own Sold by section).
 * Key: `${itemHref}|${vendorName}` → copper.
 */
export const VENDOR_STOCK_COPPER_OVERRIDES = new Map([
  [
    '/db/equipment/item_goblin_merchant_fabric_armor_iv|Hernand Tailor\'s Shop',
    246,
  ],
  [
    '/db/miscellaneous/item_collection_prop_tool_0002|Hernand Farmhouse Provisioner\'s Shop',
    15,
  ],
  [
    "/db/miscellaneous/item_collection_prop_tool_0002|Pailune Beighen Provisioner's Shop",
    15,
  ],
  ['/db/miscellaneous/item_collection_prop_tool_0002|Camp Consumables', 14],
])

export function overrideVendorStockCopper(itemHref, vendorName, copper) {
  if (!itemHref || !vendorName) return copper
  const key = `${itemHref}|${vendorName}`
  return VENDOR_STOCK_COPPER_OVERRIDES.get(key) ?? copper
}