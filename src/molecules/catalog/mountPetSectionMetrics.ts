/** Maps mount catalog_1 stat chip labels to stored metric keys. */
export const MOUNT_PET_SECTION_METRIC_LABELS: Record<string, string> = {
  Health: 'health',
  Stamina: 'stamina',
  Attack: 'attack',
  Defense: 'defense',
  'Movement Speed': 'movementSpeed',
  Acceleration: 'acceleration',
  Handling: 'handling',
  'Jump Power': 'jumpPower',
}

export const MOUNT_PET_METRIC_DEFINITIONS = [
  {
    key: 'health',
    label: 'Health',
    unit: 'flat',
    metric_group: 'combat',
    higher_is_better: 1,
  },
  {
    key: 'stamina',
    label: 'Stamina',
    unit: 'flat',
    metric_group: 'combat',
    higher_is_better: 1,
  },
  {
    key: 'jumpPower',
    label: 'Jump Power',
    unit: 'flat',
    metric_group: 'mobility',
    higher_is_better: 1,
  },
] as const

export function sectionTokenText(token: string | number): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

/** True when the section encodes the standard mount combat/mobility stat block. */
export function isMountCombatStatSection(lineTokens: Array<string | number>): boolean {
  const tokens = lineTokens.map(sectionTokenText)
  return (
    tokens.includes('Health') &&
    tokens.includes('Stamina') &&
    tokens.includes('Jump Power')
  )
}

/** Reads numeric mount stats from a catalog_1 section; returns {} when the block is absent. */
export function parseMountCombatSectionMetrics(
  lineTokens: Array<string | number>,
): Record<string, number> {
  if (!isMountCombatStatSection(lineTokens)) {
    return {}
  }
  const tokens = lineTokens.map(sectionTokenText)
  const values: Record<string, number> = {}
  for (let index = 0; index < tokens.length - 1; index += 1) {
    const metricKey = MOUNT_PET_SECTION_METRIC_LABELS[tokens[index] ?? '']
    if (!metricKey) continue
    const raw = tokens[index + 1] ?? ''
    if (!/^-?\d+(\.\d+)?$/.test(raw)) continue
    values[metricKey] = Number(raw)
  }
  return values
}