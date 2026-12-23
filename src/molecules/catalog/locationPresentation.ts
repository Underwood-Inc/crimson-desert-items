/** Remove quest lines already shown under Quest Rewards; keep other location quest entries. */
export function filterLocationTokens(lineTokens: string[], questRewardTokens: Set<string>): string[] {
  if (questRewardTokens.size === 0) return lineTokens
  const filtered: string[] = []
  for (let index = 0; index < lineTokens.length; index += 1) {
    const token = lineTokens[index]?.trim() ?? ''
    if (!token) continue
    if (token === 'Quest Rewards') continue
    if (token === '(21)') continue
    if (/^Show all \d+ quests?$/i.test(token)) continue
    if (token === '(2)') continue
    if (questRewardTokens.has(token)) continue
    filtered.push(lineTokens[index] ?? token)
  }
  return filtered
}