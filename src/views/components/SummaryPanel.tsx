import { useMediaQuery } from '../hooks/useMediaQuery.ts'

export interface SummaryPanelProps {
  lines: string[]
}

const MOBILE_LAYOUT_QUERY = '(max-width: 767px)'

export function SummaryPanel({ lines }: SummaryPanelProps) {
  const mobileLayout = useMediaQuery(MOBILE_LAYOUT_QUERY)
  if (lines.length === 0) return null
  if (mobileLayout && lines.length > 1) {
    return (
      <aside className="result-summary result-summary-compact" aria-live="polite">
        <details className="result-summary-details">
          <summary>{lines[0]}</summary>
          {lines.slice(1).map((line) => (
            <p key={line}>{line}</p>
          ))}
        </details>
      </aside>
    )
  }
  return (
    <aside className="result-summary" aria-live="polite">
      {lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
    </aside>
  )
}
