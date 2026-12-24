export interface SummaryPanelProps {
  headline: string
  lines: string[]
}

export function SummaryPanel({ headline, lines }: SummaryPanelProps) {
  if (lines.length === 0) return null
  return (
    <aside className="result-summary result-summary-compact" aria-live="polite">
      <details className="result-summary-details">
        <summary>{headline}</summary>
        <div className="result-summary-body">
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      </details>
    </aside>
  )
}