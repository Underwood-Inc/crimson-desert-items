export interface SummaryPanelProps {
  lines: string[]
}

export function SummaryPanel({ lines }: SummaryPanelProps) {
  if (lines.length === 0) return null
  return (
    <aside className="result-summary" aria-live="polite">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </aside>
  )
}
