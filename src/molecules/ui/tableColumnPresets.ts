import type { ColumnResizeSpec } from './columnResize.ts'

export const CATALOG_ICON_COLUMN_PX = 52
export const CATALOG_GRID_GAP_PX = 8
export const CATALOG_ROW_PADDING_X_PX = 24

const catalogName: ColumnResizeSpec = {
  id: 'name',
  label: 'Name',
  defaultWidthPx: 240,
  minWidthPx: 80,
  maxWidthPx: 720,
}

const catalogCategory: ColumnResizeSpec = {
  id: 'category',
  label: 'Category',
  defaultWidthPx: 132,
  minWidthPx: 64,
  maxWidthPx: 360,
}

const catalogSlot: ColumnResizeSpec = {
  id: 'slot',
  label: 'Slot',
  defaultWidthPx: 120,
  minWidthPx: 64,
  maxWidthPx: 280,
}

const catalogItemType: ColumnResizeSpec = {
  id: 'itemType',
  label: 'Type',
  defaultWidthPx: 80,
  minWidthPx: 64,
  maxWidthPx: 240,
}

const catalogRarity: ColumnResizeSpec = {
  id: 'rarity',
  label: 'Rarity',
  defaultWidthPx: 90,
  minWidthPx: 64,
  maxWidthPx: 200,
}

const catalogUsableBy: ColumnResizeSpec = {
  id: 'usableBy',
  label: 'Usable by',
  defaultWidthPx: 120,
  minWidthPx: 64,
  maxWidthPx: 400,
}

const catalogUsableOn: ColumnResizeSpec = {
  id: 'usableOn',
  label: 'Usable on',
  defaultWidthPx: 200,
  minWidthPx: 96,
  maxWidthPx: 520,
}

function catalogMetric(metricKey: string, metricLabel: string): ColumnResizeSpec {
  return {
    id: metricKey,
    label: metricLabel,
    defaultWidthPx: 110,
    minWidthPx: 64,
    maxWidthPx: 240,
  }
}

const catalogFlags: ColumnResizeSpec = {
  id: 'flags',
  label: 'Flags',
  defaultWidthPx: 80,
  minWidthPx: 64,
  maxWidthPx: 200,
}

export function catalogTableResizeSpecs(options: {
  metricKey: string
  metricLabel: string
  showAcquisition: boolean
  showUsableOn: boolean
  narrowViewport: boolean
}): ColumnResizeSpec[] {
  if (options.showAcquisition) {
    if (options.narrowViewport) {
      return [
        { ...catalogName, defaultWidthPx: 200 },
        { id: 'acquisitionStatus', label: 'Status', defaultWidthPx: 156, minWidthPx: 80, maxWidthPx: 280 },
        { id: 'locationText', label: 'Location', defaultWidthPx: 180, minWidthPx: 100, maxWidthPx: 480 },
        { id: 'acquisitionText', label: 'Acquisition', defaultWidthPx: 200, minWidthPx: 100, maxWidthPx: 520 },
        { id: 'tamingMethod', label: 'Taming', defaultWidthPx: 160, minWidthPx: 80, maxWidthPx: 400 },
      ]
    }
    return [
      { ...catalogName, defaultWidthPx: 200 },
      { id: 'acquisitionStatus', label: 'Status', defaultWidthPx: 168, minWidthPx: 80, maxWidthPx: 280 },
      { id: 'locationText', label: 'Location', defaultWidthPx: 220, minWidthPx: 120, maxWidthPx: 520 },
      { id: 'acquisitionText', label: 'Acquisition', defaultWidthPx: 240, minWidthPx: 120, maxWidthPx: 560 },
      { id: 'tamingMethod', label: 'Taming', defaultWidthPx: 180, minWidthPx: 80, maxWidthPx: 420 },
    ]
  }

  if (options.showUsableOn) {
    if (options.narrowViewport) {
      return [
        { ...catalogName, defaultWidthPx: 112, minWidthPx: 72, maxWidthPx: 200 },
        { ...catalogUsableOn, defaultWidthPx: 148, minWidthPx: 96, maxWidthPx: 999 },
        { ...catalogMetric(options.metricKey, options.metricLabel), defaultWidthPx: 72, minWidthPx: 56, maxWidthPx: 96 },
      ]
    }
    return [
      { ...catalogName, defaultWidthPx: 220 },
      catalogUsableOn,
      catalogRarity,
      catalogMetric(options.metricKey, options.metricLabel),
      catalogFlags,
    ]
  }

  if (options.narrowViewport) {
    return [
      { ...catalogName, defaultWidthPx: 200 },
      { ...catalogSlot, defaultWidthPx: 90 },
      catalogMetric(options.metricKey, options.metricLabel),
    ]
  }

  return [
    catalogName,
    catalogCategory,
    catalogSlot,
    catalogItemType,
    catalogRarity,
    catalogUsableBy,
    catalogMetric(options.metricKey, options.metricLabel),
    catalogFlags,
  ]
}

export function catalogTableLayoutKey(options: {
  showAcquisition: boolean
  showUsableOn: boolean
  narrowViewport: boolean
}): string {
  return options.showAcquisition
    ? options.narrowViewport
      ? 'acquisition-narrow'
      : 'acquisition-wide'
    : options.showUsableOn
      ? options.narrowViewport
        ? 'usable-on-narrow'
        : 'usable-on-wide'
      : options.narrowViewport
        ? 'standard-narrow'
        : 'standard-wide'
}

export const CRAFT_LIST_GRID_GAP_PX = 8
export const CRAFT_LIST_PADDING_X_PX = 24

export function craftProfitTableSpecs(narrowViewport: boolean): ColumnResizeSpec[] {
  if (narrowViewport) {
    return [
      { id: 'item', label: 'Item', defaultWidthPx: 200, minWidthPx: 100, maxWidthPx: 640 },
      { id: 'sell', label: 'Sell price', defaultWidthPx: 96, minWidthPx: 72, maxWidthPx: 200 },
      { id: 'cost', label: 'Material cost', defaultWidthPx: 110, minWidthPx: 72, maxWidthPx: 220 },
      { id: 'profit', label: 'Profit', defaultWidthPx: 96, minWidthPx: 72, maxWidthPx: 200 },
    ]
  }
  return [
    { id: 'item', label: 'Item', defaultWidthPx: 280, minWidthPx: 120, maxWidthPx: 720 },
    { id: 'sell', label: 'Sell price', defaultWidthPx: 110, minWidthPx: 72, maxWidthPx: 220 },
    { id: 'cost', label: 'Material cost', defaultWidthPx: 130, minWidthPx: 80, maxWidthPx: 260 },
    { id: 'profit', label: 'Profit', defaultWidthPx: 110, minWidthPx: 72, maxWidthPx: 220 },
  ]
}

export function craftProfitLayoutKey(narrowViewport: boolean): string {
  return narrowViewport ? 'narrow' : 'wide'
}

export function compareTableLayoutKey(columnCount: number, narrowViewport: boolean): string {
  return narrowViewport ? `cols-${columnCount}-narrow` : `cols-${columnCount}`
}

export function compareTableSpecs(
  columnIds: string[],
  metricLabel: string,
  options?: { narrowViewport?: boolean },
): ColumnResizeSpec[] {
  const itemCount = columnIds.length
  const narrow = options?.narrowViewport ?? false
  const metricDefault = narrow
    ? itemCount <= 2
      ? 84
      : 96
    : itemCount <= 2
      ? 132
      : 152
  const itemDefault = itemCount <= 2 ? 128 : itemCount === 3 ? 120 : 108
  const itemMax = itemCount <= 2 ? 720 : 360
  return [
    {
      id: 'metric',
      label: metricLabel,
      defaultWidthPx: metricDefault,
      minWidthPx: narrow ? (itemCount <= 2 ? 56 : 64) : 88,
      maxWidthPx: narrow ? (itemCount <= 2 ? 96 : 112) : 280,
      fillBehavior: 'fixed',
    },
    ...columnIds.map((id) => ({
      id,
      label: `Item`,
      defaultWidthPx: itemDefault,
      minWidthPx: 72,
      maxWidthPx: itemMax,
      fillBehavior: 'grow' as const,
    })),
  ]
}

export function detailMetricTableSpecs(columns: string[]): ColumnResizeSpec[] {
  return columns.map((label, index) => ({
    id: `col-${index}-${label}`,
    label,
    defaultWidthPx: index === 0 ? 140 : 96,
    minWidthPx: index === 0 ? 80 : 64,
    maxWidthPx: index === 0 ? 360 : 240,
  }))
}

export const FOOD_TRUST_POINTS_COLUMN_MIN_PX = 112

export function foodTrustTableSpecs(): ColumnResizeSpec[] {
  return [
    {
      id: 'item',
      label: 'Item',
      defaultWidthPx: 280,
      minWidthPx: 96,
      maxWidthPx: 960,
      fillBehavior: 'grow',
    },
    {
      id: 'points',
      label: 'Trust Points',
      defaultWidthPx: FOOD_TRUST_POINTS_COLUMN_MIN_PX,
      minWidthPx: FOOD_TRUST_POINTS_COLUMN_MIN_PX,
      maxWidthPx: 160,
      fillBehavior: 'fixed',
    },
  ]
}

export function craftIngredientTableSpecs(headers: string[]): ColumnResizeSpec[] {
  return headers.map((label, index) => ({
    id: `col-${index}-${label}`,
    label,
    defaultWidthPx: index === 0 ? 152 : index === 1 ? 72 : 120,
    minWidthPx: index === 0 ? 96 : 56,
    maxWidthPx: index === 0 ? 400 : 280,
  }))
}