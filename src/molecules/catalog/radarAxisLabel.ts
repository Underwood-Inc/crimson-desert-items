/** Split long radar axis labels onto two lines at a word boundary when needed. */
export function radarAxisLabelLines(label: string): string[] {
  const trimmed = label.trim()
  if (trimmed.length <= 18) return [trimmed]
  const mid = Math.ceil(trimmed.length / 2)
  let split = trimmed.lastIndexOf(' ', mid)
  if (split < 4) split = trimmed.indexOf(' ', mid)
  if (split < 0) return [trimmed]
  return [trimmed.slice(0, split), trimmed.slice(split + 1)]
}