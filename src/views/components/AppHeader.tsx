import type { ReactNode } from 'react'
import { cls } from '../cls.ts'
import styles from './AppHeader.module.scss'

export interface AppHeaderProps {
  title: string
  subtitle: string
  stats: string
  action?: ReactNode
}

export function AppHeader({ title, subtitle, stats, action }: AppHeaderProps) {
  return (
    <header className={cls(styles, 'app-header')}>
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className={cls(styles, 'header-end')}>
        {action}
        <div className={cls(styles, 'header-stats')}>{stats}</div>
      </div>
    </header>
  )
}
