import type { ReactNode } from 'react'
import { materialTooltipId } from '../../atoms/tooltipTarget.ts'
import { RichTooltipTrigger } from './RichTooltipTrigger.tsx'

export function MaterialTooltipTrigger({
  name,
  materialItemId,
  className,
  children,
}: {
  name: string
  materialItemId: (name: string) => string | null
  className?: string
  children: ReactNode
}) {
  const itemId = materialItemId(name)
  if (!itemId) return <>{children}</>
  return (
    <RichTooltipTrigger tooltipId={materialTooltipId(itemId)} className={className}>
      {children}
    </RichTooltipTrigger>
  )
}