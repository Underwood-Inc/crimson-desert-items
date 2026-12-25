export interface TriggerRect {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface PlaceSelectMenuInput {
  trigger: TriggerRect
  viewportWidth: number
  viewportHeight: number
  menuAlign?: 'start' | 'end'
  minMenuWidth?: number
  margin?: number
  minMaxHeight?: number
  maxMaxHeight?: number
  flipThreshold?: number
}

export interface PlaceSelectMenuResult {
  left: number
  top: number
  width: number
  maxHeight: number
  openUp: boolean
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** Anchor a portaled select menu to its trigger, clamped inside the viewport. */
export function placeSelectMenu(input: PlaceSelectMenuInput): PlaceSelectMenuResult {
  const margin = input.margin ?? 8
  const minMenuWidth = input.minMenuWidth ?? 240
  const minMaxHeight = input.minMaxHeight ?? 180
  const maxMaxHeight = input.maxMaxHeight ?? 520
  const flipThreshold = input.flipThreshold ?? 240
  const menuAlign = input.menuAlign ?? 'start'
  const { trigger, viewportWidth, viewportHeight } = input

  const width = Math.max(trigger.width, minMenuWidth)
  const preferredLeft = menuAlign === 'end' ? trigger.right - width : trigger.left
  const left = clamp(preferredLeft, margin, Math.max(margin, viewportWidth - width - margin))

  const spaceBelow = viewportHeight - trigger.bottom - margin
  const spaceAbove = trigger.top - margin
  const openUp = spaceBelow < flipThreshold && spaceAbove > spaceBelow
  const maxHeight = Math.max(
    minMaxHeight,
    Math.min(maxMaxHeight, openUp ? spaceAbove - 4 : spaceBelow - 4),
  )
  const top = openUp
    ? Math.max(margin, trigger.top - maxHeight - 4)
    : trigger.bottom + 4

  return { left, top, width, maxHeight, openUp }
}

export function menuAlignedToTrigger(
  trigger: TriggerRect,
  menuLeft: number,
  tolerance = 2,
): boolean {
  return Math.abs(menuLeft - trigger.left) <= tolerance
}