import type { RefinementAlternativeView, RefinementChip, RefinementLevelView } from './refinementTypes.ts'

export type RefinementPathKind = 'materials' | 'duplicate_gear' | 'other'

export interface RefinementPathOption {
  key: string
  kind: RefinementPathKind
  title: string
  chips: RefinementChip[]
  stored: string[]
}

export interface RefinementLevelPaths {
  stepLabel: string
  reachedFrom: string | null
  primary: RefinementPathOption | null
  alternateMaterialSets: RefinementPathOption[]
  duplicateGearOptions: RefinementPathOption[]
  otherOptions: RefinementPathOption[]
}

function compact(value: string): string {
  return value.replace(/\s+/g, '').toLowerCase()
}

function chipQuantityNumber(quantity: string): number {
  const match = quantity.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
  if (!match) return 1
  const numeric = Number(match[0])
  return Number.isFinite(numeric) ? numeric : 1
}

export function chipMultisetSignature(chips: RefinementChip[]): string {
  const counts = new Map<string, number>()
  for (const chip of chips) {
    const name = chip.name.trim().toLowerCase()
    if (!name) continue
    counts.set(name, (counts.get(name) ?? 0) + chipQuantityNumber(chip.quantity))
  }
  return [...counts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, count]) => `${name}×${count}`)
    .join('|')
}

export function classifyAlternativeLabel(label: string): RefinementPathKind {
  const trimmed = label.trim()
  if (/\balt\b/i.test(trimmed)) return 'duplicate_gear'
  if (/duplicate/i.test(trimmed)) return 'duplicate_gear'
  if (/material/i.test(trimmed)) return 'materials'
  return 'other'
}

function optionTitle(kind: RefinementPathKind, label: string, copy: RefinementPathCopy): string {
  if (kind === 'duplicate_gear') return copy.duplicateGearPath
  if (kind === 'materials' && label.trim()) return label.trim()
  if (label.trim()) return label.trim()
  return copy.alternativePath
}

export interface RefinementPathCopy {
  materialsPath: string
  duplicateGearPath: string
  alternativePath: string
  refinementStep: (fromLabel: string, toLabel: string) => string
}

function dedupeOptions(options: RefinementPathOption[]): RefinementPathOption[] {
  const seen = new Set<string>()
  const kept: RefinementPathOption[] = []
  for (const option of options) {
    const signature = `${option.kind}|${chipMultisetSignature(option.chips)}|${option.stored.map(compact).join('|')}`
    if (seen.has(signature)) continue
    seen.add(signature)
    kept.push(option)
  }
  return kept
}

function alternativeToOption(
  alternative: RefinementAlternativeView,
  copy: RefinementPathCopy,
): RefinementPathOption {
  const kind = classifyAlternativeLabel(alternative.label)
  return {
    key: `${kind}|${chipMultisetSignature(alternative.chips)}|${alternative.label}`,
    kind,
    title: optionTitle(kind, alternative.label, copy),
    chips: alternative.chips,
    stored: alternative.stored,
  }
}

export function buildLevelPaths(level: RefinementLevelView, copy: RefinementPathCopy): RefinementLevelPaths {
  const fromLabel = level.reachedFrom ?? `+${level.level - 1}`
  const toLabel = level.label
  const stepLabel =
    level.reachedFrom != null ? copy.refinementStep(fromLabel, toLabel) : toLabel

  const primary: RefinementPathOption | null =
    level.materials.length > 0 || level.materialText.length > 0
      ? {
          key: `primary|${chipMultisetSignature(level.materials)}`,
          kind: 'materials',
          title: copy.materialsPath,
          chips: level.materials,
          stored: level.materialText,
        }
      : level.materialSets[0]
        ? {
            key: `primary-set|${chipMultisetSignature(level.materialSets[0].chips)}`,
            kind: 'materials',
            title: copy.materialsPath,
            chips: level.materialSets[0].chips,
            stored: level.materialSets[0].stored,
          }
        : null

  const alternateMaterialSets: RefinementPathOption[] = level.materialSets.slice(primary ? 1 : 0).map((entry, index) => ({
    key: `material-set-${index}|${chipMultisetSignature(entry.chips)}`,
    kind: 'materials' as const,
    title: copy.alternativePath,
    chips: entry.chips,
    stored: entry.stored,
  }))

  const parsedAlternatives = level.alternatives.map((alternative) => alternativeToOption(alternative, copy))
  const duplicateGearOptions = dedupeOptions(parsedAlternatives.filter((entry) => entry.kind === 'duplicate_gear'))
  const otherOptions = dedupeOptions(parsedAlternatives.filter((entry) => entry.kind === 'other'))
  const materialAlts = dedupeOptions(parsedAlternatives.filter((entry) => entry.kind === 'materials'))

  return {
    stepLabel,
    reachedFrom: level.reachedFrom,
    primary,
    alternateMaterialSets: dedupeOptions([...alternateMaterialSets, ...materialAlts]),
    duplicateGearOptions,
    otherOptions,
  }
}

export function levelHasPathChoices(paths: RefinementLevelPaths): boolean {
  return (
    paths.duplicateGearOptions.length > 0 ||
    paths.alternateMaterialSets.length > 0 ||
    paths.otherOptions.length > 0
  )
}