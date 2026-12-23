export interface InstallButtonProps {
  label: string
  onClick: () => void
}

export function InstallButton({ label, onClick }: InstallButtonProps) {
  return (
    <button type="button" className="install-button" onClick={onClick}>
      {label}
    </button>
  )
}
