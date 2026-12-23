import type { Acquisition } from '../../atoms/itemRecord.ts'
import { expandCraftStation, pairVendorTokens } from './vendorPresentation.ts'

const COMMENTARY_PATTERN =
  /shops list it here only after you have found it yourself[^.]*\.?/gi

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
      const expandedStation = acquisition.station
        ? expandCraftStation(acquisition.station)
        : null
      const station = expandedStation ? ` at ${expandedStation}` : ''
      const blueprint = acquisition.blueprint
        ? ` (requires ${acquisition.blueprint})`
        : ''
      return [`Crafted${station}${materials ? ` using ${materials}` : ''}${blueprint}.`]
    }
    case 'vendor': {
      const tokens = (acquisition.vendors ?? []).filter(
        (vendor) =>
          !/^\d+(\.\d+)?$/.test(vendor) && !/^once you have\b/i.test(vendor),
      )
      const { vendors } = pairVendorTokens(tokens)
      if (vendors.length > 0) {
        return vendors.map((row) => {
          const shop = row.shop.trim()
          return shop.length > 0
            ? `Sold by ${row.seller} at ${shop}.`
            : `Sold by ${row.seller}.`
        })
      }
      return tokens.length > 0 ? [`Sold by ${tokens.join(', ')}.`] : ['Sold by a vendor.']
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
