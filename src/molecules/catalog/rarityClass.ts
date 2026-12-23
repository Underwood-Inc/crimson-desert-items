export function rarityClass(rarity: string | null): string {
  if (!rarity) return 'rarity-none'
  return `rarity-${rarity.toLowerCase()}`
}
