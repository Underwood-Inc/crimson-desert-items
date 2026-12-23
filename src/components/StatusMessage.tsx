export interface StatusMessageProps {
  text: string
}

export function StatusMessage({ text }: StatusMessageProps) {
  return <div className="status-panel">{text}</div>
}
