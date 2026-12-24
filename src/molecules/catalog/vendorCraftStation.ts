const CRAFT_STATION_EXPANSIONS: Record<string, string> = {
  'Cook WildFryingpan': 'Campfire Frying Pan',
  WitchCraft: "Witch's Workshop",
  'Cook WildPot': 'Cook Wild Pot',
  'Cook KukuPot': 'Cook Kuku Pot',
  WildPot: 'Wild Pot',
  KukuPot: 'Kuku Pot',
}

export function expandCraftStation(station: string | null): string | null {
  if (!station) return null
  const trimmed = station.trim()
  return CRAFT_STATION_EXPANSIONS[trimmed] ?? trimmed
}