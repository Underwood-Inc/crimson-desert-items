/** Ensures wrapped header lines break on spaces or hyphenation, not inside a word. */
export function assertHeaderWrapsOnWordBoundaries(lines: string[], fullText: string): void {
  const words = fullText.split(/\s+/).filter(Boolean)
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
    const previousTrimmed = lineIndex > 0 ? lines[lineIndex - 1]!.trim() : ''
    const trimmed = lines[lineIndex]!.trim()
    if (!trimmed) continue
    if (trimmed.endsWith('-')) continue
    for (const word of words) {
      if (trimmed === word || trimmed.endsWith(` ${word}`) || trimmed.endsWith(word)) {
        continue
      }
      for (let index = 1; index < word.length; index += 1) {
        const prefix = word.slice(0, index)
        const suffix = word.slice(index)
        if (trimmed.endsWith(prefix) && prefix.length < word.length) {
          throw new Error(`line "${trimmed}" breaks inside "${word}" after "${prefix}"`)
        }
        const hyphenContinuation = previousTrimmed.endsWith('-')
        if (trimmed.startsWith(suffix) && !trimmed.startsWith(`-${suffix}`) && !hyphenContinuation) {
          throw new Error(`line "${trimmed}" continues "${word}" from "${suffix}" without hyphen`)
        }
      }
    }
  }
}