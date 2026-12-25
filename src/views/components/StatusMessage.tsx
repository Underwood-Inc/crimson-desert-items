import styles from './StatusMessage.module.scss'
import { cls } from '../cls.ts'
export interface StatusMessageProps {
  text: string
}

export function StatusMessage({ text }: StatusMessageProps) {
  return <div className={cls(styles, 'status-panel')}>{text}</div>
}
