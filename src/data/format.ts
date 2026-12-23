import type {
  Acquisition,
  MetricDefinition,
  MetricUnit,
  MetricValue,
} from './types.ts'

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

const COMMENTARY_PATTERN =
  /shops list it here only after you have found it yourself[^.]*\.?/gi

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

export function rarityClass(rarity: string | null): string {
  if (!rarity) return 'rarity-none'
  return `rarity-${rarity.toLowerCase()}`
}

export function formatMetricValue(
  value: number,
  unit: MetricUnit,
): string {
  if (unit === 'boolean') {
    return value ? 'Yes' : 'No'
  }
  if (unit === 'percent') {
    return `${trimNumber(value)}%`
  }
  if (unit === 'level') {
    return `Lv ${trimNumber(value)}`
  }
  if (unit === 'per_sec') {
    return `${trimNumber(value)}/s`
  }
  if (unit === 'silver') {
    return `${trimNumber(value)} silver`
  }
  return trimNumber(value)
}

export function formatMetricRange(
  metric: MetricValue,
  definition: MetricDefinition | undefined,
): string {
  const unit = definition?.unit ?? 'flat'
  if (metric.base === metric.max) {
    return formatMetricValue(metric.max, unit)
  }
  return `${formatMetricValue(metric.base, unit)} → ${formatMetricValue(metric.max, unit)}`
}

export function trimNumber(value: number): string {
  if (Number.isInteger(value)) {
    return value.toLocaleString('en-US')
  }
  return value.toLocaleString('en-US', {
    maximumFractionDigits: 2,
  })
}

export function publicAssetUrl(path: string): string {
  const base = import.meta.env.BASE_URL
  return `${base}${path.replace(/^\//, '')}`
}

export function iconUrl(icon: string | null): string | null {
  if (!icon) return null
  return publicAssetUrl(icon)
}

export function stripCommentary(text: string): string {
  return text.replace(COMMENTARY_PATTERN, '').replace(/\s+,/g, ',').replace(/\s{2,}/g, ' ').trim()
}

const SPECIFIC_LOCATION =
  /\b(zone|landmark|coordinates?|map reference|nearest)\b|\b-?\d+(?:\.\d+)?\s*,\s*-?\d+(?:\.\d+)?\b/i

export function withUnconfirmedSpot(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return 'The exact spot is unconfirmed.'
  if (/exact spot is unconfirmed/i.test(trimmed)) return trimmed
  if (SPECIFIC_LOCATION.test(trimmed)) return trimmed.endsWith('.') ? trimmed : `${trimmed}.`
  const base = trimmed.endsWith('.') ? trimmed : `${trimmed}.`
  return `${base} The exact spot is unconfirmed.`
}

export function acquisitionLines(acquisition: Acquisition): string[] {
  switch (acquisition.type) {
    case 'crafting': {
      const materials = (acquisition.materials ?? [])
        .map((material) => `${material.quantity}x ${material.name}`)
        .join(', ')
      const station = acquisition.station ? ` at ${acquisition.station}` : ''
      const blueprint = acquisition.blueprint
        ? ` (requires ${acquisition.blueprint})`
        : ''
      return [`Crafted${station}${materials ? ` using ${materials}` : ''}${blueprint}.`]
    }
    case 'vendor': {
      const vendors = (acquisition.vendors ?? []).filter(
        (vendor) =>
          !/^\d+(\.\d+)?$/.test(vendor) && !/^once you have\b/i.test(vendor),
      )
      return vendors.length > 0 ? [`Sold by ${vendors.join(', ')}.`] : ['Sold by a vendor.']
    }
    case 'drop': {
      const enemies = acquisition.enemies ?? []
      if (enemies.length === 0) return ['Dropped by enemies.']
      return enemies.map((entry) => `${entry.enemy}: ${entry.rate}`)
    }
    case 'quest': {
      const quests = acquisition.quests ?? []
      return quests.length > 0
        ? [`Quest reward: ${quests.join(', ')}.`]
        : ['Quest reward.']
    }
    case 'world_location': {
      const summary = acquisition.summary.trim()
      if (summary) return [withUnconfirmedSpot(summary)]
      const locations = acquisition.locations ?? []
      return [
        withUnconfirmedSpot(
          locations.length > 0 ? `Found at ${locations.join(', ')}.` : 'Found in the world.',
        ),
      ]
    }
    case 'world_object': {
      const summary = acquisition.summary.trim()
      if (summary) return [withUnconfirmedSpot(summary)]
      const objects = acquisition.objects ?? []
      return [
        withUnconfirmedSpot(
          objects.length > 0 ? `Found in ${objects.join(', ')}.` : 'Found on a world object.',
        ),
      ]
    }
    case 'container': {
      const containers = acquisition.containers ?? []
      return containers.length > 0
        ? [`Found in ${containers.join(', ')}.`]
        : ['Found in a container.']
    }
    case 'dispatch': {
      const operations = acquisition.operations ?? []
      return operations.length > 0
        ? [`Dispatch: ${operations.join(', ')}.`]
        : ['Dispatch reward.']
    }
    case 'npc_trust': {
      const npcs = acquisition.npcs ?? []
      return npcs.length > 0
        ? [`NPC trust: ${npcs.join(', ')}.`]
        : ['NPC trust reward.']
    }
    case 'starting_gear': {
      const characters = acquisition.characters ?? []
      return characters.length > 0
        ? [`Starting gear for ${characters.join(', ')}.`]
        : ['Starting gear.']
    }
    case 'salvage': {
      const places = (acquisition.items ?? []).filter(
        (entry) =>
          !/found it yourself/i.test(entry) && !/^\d+(\.\d+)?$/.test(entry),
      )
      return places.length > 0
        ? [`Buyback from ${places.join(', ')}.`]
        : ['Buyback available.']
    }
    default: {
      const cleaned = stripCommentary(acquisition.summary)
      return cleaned ? [cleaned] : []
    }
  }
}

export function metricGroupLabel(group: string): string {
  return titleCase(group.replaceAll('_', ' '))
}
