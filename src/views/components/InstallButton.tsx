import styles from './InstallButton.module.scss'
import { cls } from '../cls.ts'
export interface InstallButtonProps {
  label: string
  onClick: () => void
}

export function InstallButton({ label, onClick }: InstallButtonProps) {
  return (
    <button type="button" className={cls(styles, 'install-button')} onClick={onClick}>
      {label}
    </button>
  )
}
