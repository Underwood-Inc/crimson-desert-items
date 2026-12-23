import type { ReactNode } from 'react'

export interface AppHeaderProps {
  title: string
  subtitle: string
  stats: string
  action?: ReactNode
}

export function AppHeader({ title, subtitle, stats, action }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="header-end">
        {action}
        <div className="header-stats">{stats}</div>
      </div>
    </header>
  )
}
