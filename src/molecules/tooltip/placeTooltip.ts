export interface RectLike {
  left: number
  top: number
  right: number
  bottom: number
  width: number
  height: number
}

export interface PlaceTooltipInput {
  cursorX: number
  cursorY: number
  width: number
  height: number
  viewportWidth: number
  viewportHeight: number
  avoid?: RectLike | null
  pad?: number
  offset?: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function overlaps(left: number, top: number, width: number, height: number, avoid: RectLike): boolean {
  return left < avoid.right && left + width > avoid.left && top < avoid.bottom && top + height > avoid.top
}

function clampPlacement(
  left: number,
  top: number,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  pad: number,
): { left: number; top: number } {
  return {
    left: clamp(left, pad, Math.max(pad, viewportWidth - width - pad)),
    top: clamp(top, pad, Math.max(pad, viewportHeight - height - pad)),
  }
}

export function placeFollowCursor(input: PlaceTooltipInput): { left: number; top: number } {
  const pad = input.pad ?? 8
  const offset = input.offset ?? 16
  const { cursorX, cursorY, width, height, viewportWidth, viewportHeight, avoid } = input

  const candidates = [
    { left: cursorX + offset, top: cursorY + offset },
    { left: cursorX - width - offset, top: cursorY + offset },
    { left: cursorX + offset, top: cursorY - height - offset },
    { left: cursorX - width - offset, top: cursorY - height - offset },
  ]

  if (avoid) {
    candidates.push(
      { left: avoid.right + offset, top: cursorY },
      { left: avoid.left - width - offset, top: cursorY },
      { left: cursorX + offset, top: avoid.bottom + offset },
      { left: cursorX + offset, top: avoid.top - height - offset },
    )
  }

  if (avoid) {
    candidates.push(
      { left: pad, top: pad },
      { left: viewportWidth - width - pad, top: pad },
      { left: pad, top: viewportHeight - height - pad },
      { left: viewportWidth - width - pad, top: viewportHeight - height - pad },
    )
  }

  let best = clampPlacement(
    candidates[0]?.left ?? pad,
    candidates[0]?.top ?? pad,
    width,
    height,
    viewportWidth,
    viewportHeight,
    pad,
  )
  let bestOverlap = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const placed = clampPlacement(
      candidate.left,
      candidate.top,
      width,
      height,
      viewportWidth,
      viewportHeight,
      pad,
    )
    if (!avoid || !overlaps(placed.left, placed.top, width, height, avoid)) {
      return placed
    }
    const overlapWidth =
      Math.min(placed.left + width, avoid.right) - Math.max(placed.left, avoid.left)
    const overlapHeight =
      Math.min(placed.top + height, avoid.bottom) - Math.max(placed.top, avoid.top)
    const area = Math.max(0, overlapWidth) * Math.max(0, overlapHeight)
    if (area < bestOverlap) {
      bestOverlap = area
      best = placed
    }
  }

  return best
}

export function placeBesideAnchor(
  anchor: RectLike,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  pad = 8,
): { left: number; top: number } {
  return placeFollowCursor({
    cursorX: anchor.right,
    cursorY: anchor.top,
    width,
    height,
    viewportWidth,
    viewportHeight,
    avoid: anchor,
    pad,
  })
}

function overlapArea(
  left: number,
  top: number,
  width: number,
  height: number,
  obstacle: RectLike,
): number {
  const overlapWidth = Math.min(left + width, obstacle.right) - Math.max(left, obstacle.left)
  const overlapHeight = Math.min(top + height, obstacle.bottom) - Math.max(top, obstacle.top)
  return Math.max(0, overlapWidth) * Math.max(0, overlapHeight)
}

function totalOverlapArea(
  left: number,
  top: number,
  width: number,
  height: number,
  obstacles: RectLike[],
): number {
  return obstacles.reduce((sum, obstacle) => sum + overlapArea(left, top, width, height, obstacle), 0)
}

/** Prefer placements that stay on screen and avoid overlapping pinned or parent tooltips. */
export function placeBesideAnchorAvoiding(
  anchor: RectLike,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  obstacles: RectLike[],
  pad = 8,
): { left: number; top: number } {
  const offset = 12
  const candidates = [
    { left: anchor.right + offset, top: anchor.top },
    { left: anchor.left - width - offset, top: anchor.top },
    { left: anchor.left + anchor.width / 2 - width / 2, top: anchor.bottom + offset },
    { left: anchor.left + anchor.width / 2 - width / 2, top: anchor.top - height - offset },
    { left: pad, top: pad },
    { left: viewportWidth - width - pad, top: pad },
    { left: pad, top: viewportHeight - height - pad },
    { left: viewportWidth - width - pad, top: viewportHeight - height - pad },
  ]

  let best = clampPlacement(candidates[0]!.left, candidates[0]!.top, width, height, viewportWidth, viewportHeight, pad)
  let bestScore = Number.POSITIVE_INFINITY

  for (const candidate of candidates) {
    const placed = clampPlacement(
      candidate.left,
      candidate.top,
      width,
      height,
      viewportWidth,
      viewportHeight,
      pad,
    )
    const score = totalOverlapArea(placed.left, placed.top, width, height, obstacles)
    if (score < bestScore) {
      bestScore = score
      best = placed
    }
    if (score === 0) return placed
  }

  return best
}

/** Prefer showing the tip above the anchor so it does not cover inline prices beside a coin. */
export function placeAboveAnchor(
  anchor: RectLike,
  width: number,
  height: number,
  viewportWidth: number,
  viewportHeight: number,
  gap = 6,
  pad = 8,
): { left: number; top: number } {
  const centerX = anchor.left + anchor.width / 2
  const above = clampPlacement(
    centerX - width / 2,
    anchor.top - height - gap,
    width,
    height,
    viewportWidth,
    viewportHeight,
    pad,
  )
  if (above.top >= pad && above.top + height <= anchor.top) {
    return above
  }
  return placeBesideAnchor(anchor, width, height, viewportWidth, viewportHeight, pad)
}
