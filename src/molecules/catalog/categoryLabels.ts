const CATEGORY_LABELS: Record<string, string> = {
  abyss_gear: 'Abyss Gear',
  accessories: 'Accessories',
  ammunition: 'Ammunition',
  armor: 'Armor',
  consumables: 'Consumables',
  materials: 'Materials',
  miscellaneous: 'Miscellaneous',
  mount_gear: 'Mount Gear',
  tools: 'Tools',
  shields: 'Shields',
  weapons: 'Weapons',
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? titleCase(category.replaceAll('_', ' '))
}

export function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function slotLabel(item: { category: string; subcategory: string | null }): string {
  return item.subcategory ?? categoryLabel(item.category)
}

export function itemTypeLabel(tier: string | null): string {
  return tier && tier.trim() ? tier : 'No tier'
}

export function slotGroupKey(subcategory: string | null): string {
  return subcategory && subcategory.trim() ? subcategory : ''
}

export function slotGroupLabel(subcategory: string | null): string {
  return subcategory && subcategory.trim() ? subcategory : 'No slot'
}

export function metricGroupLabel(group: string): string {
  return titleCase(group.replaceAll('_', ' '))
}
