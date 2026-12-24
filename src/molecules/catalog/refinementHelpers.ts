import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import { trimNumber } from './metricFormat.ts'
import { formatUserFacingCopy, humanizeStoredStatLabel } from './presentationCopy.ts'
import type {
  LevelDraft,
  RefinementAlternativeView,
  RefinementChip,
  RefinementLevelView,
  RefinementNote,
  RefinementStatView,
} from './refinementTypes.ts'

export const LEVEL_TOKEN = /^\+?\d+$/
export const QUANTITY_TOKEN = /^(?:\d+\s*[×xX]|[×xX]\s*\d+)$/

export function resolveIcon(name: string, iconForName: (name: string) => string | null): string | null {
  return iconForName(name) ?? iconForName(name.replace(/\s*\(\+\d+\)\s*$/, ''))
}

export function compact(value: string): string {
  return value.replace(/\s+/g, '').replace(/[×xX]/g, 'x').replace(/[’']/g, "'").toLowerCase()
}

export function factKey(value: string): string {
  return compact(value).replace(/[.,:]/g, '')
}

export function sameFact(left: string, right: string): boolean {
  return factKey(left) === factKey(right)
}

export function uniquePush(list: string[], value: string) {
  const text = value.trim()
  if (!text || text === '—' || text === '-') return
  if (list.some((entry) => entry === text)) return
  list.push(text)
}

export function levelNumber(label: string): number | null {
  const match = label.trim().match(/^\+?(\d+)$/)
  if (!match) return null
  return Number(match[1])
}

export function levelLabel(level: number, stored: string[]): string {
  const plus = stored.find((label) => label.startsWith('+'))
  return plus ?? stored[0] ?? `+${level}`
}

export function isRefinementSection(section: RestoredSection): boolean {
  return /^refinement\b/i.test(section.title.trim())
}

export function draftFor(levels: Map<number, LevelDraft>, level: number): LevelDraft {
  const existing = levels.get(level)
  if (existing) return existing
  const created: LevelDraft = {
    level,
    labels: [],
    stats: new Map(),
    statText: [],
    materials: [],
    materialKeys: new Set(),
    materialText: [],
    rawMaterials: [],
    materialSets: [],
    alternatives: [],
    priceLabel: 'Price',
    prices: [],
    extra: [],
  }
  levels.set(level, created)
  return created
}

export function addStat(draft: LevelDraft, label: string, value: string, numeric: number | null) {
  const text = value.trim()
  if ((!text || text === '—') && /[A-Za-z]/.test(label)) {
    if (!draft.stats.has(label)) draft.stats.set(label, { value: '', numeric: null, stored: [] })
    return
  }
  if (!text || text === '—') return
  if (/[A-Za-z]{3,}/.test(text) && !/^Lv\.?\s*\d+$/i.test(text)) return
  const current = draft.stats.get(label)
  if (!current) {
    draft.stats.set(label, { value: text, numeric, stored: [text] })
    return
  }
  if (!current.value && text) {
    current.value = text
    current.numeric = numeric
    current.stored = [text]
    return
  }
  if (factKey(text).startsWith(factKey(current.value)) && factKey(text) !== factKey(current.value)) return
  if (!sameFact(current.value, text) && !current.stored.some((entry) => sameFact(entry, text))) uniquePush(current.stored, text)
  if (current.numeric == null && numeric != null) current.numeric = numeric
}

export function chipKey(chip: RefinementChip): string {
  return `${compact(chip.quantity)}|${compact(chip.name)}`
}

export function quantityNumber(quantity: string): string {
  return quantity.replace(/[^\d.]/g, '')
}

export function addChip(draft: LevelDraft, chip: RefinementChip) {
  if (!chip.name.trim() || /\balt\b/i.test(chip.name)) return
  const key = chipKey(chip)
  if (draft.materialKeys.has(key)) return
  const sameAmount = draft.materials.find(
    (entry) => compact(entry.name) === compact(chip.name) && quantityNumber(entry.quantity) === quantityNumber(chip.quantity),
  )
  if (sameAmount) return
  draft.materialKeys.add(key)
  draft.materials.push(chip)
}

export function addAlternative(draft: LevelDraft, alternative: RefinementAlternativeView) {
  const key = `${alternative.label}|${alternative.chips.map(chipKey).join(',')}|${alternative.stored.join('|')}`
  if (draft.alternatives.some((entry) => `${entry.label}|${entry.chips.map(chipKey).join(',')}|${entry.stored.join('|')}` === key)) {
    return
  }
  const sameChips = draft.alternatives.find(
    (entry) => entry.label === alternative.label && entry.chips.map(chipKey).join(',') === alternative.chips.map(chipKey).join(','),
  )
  if (sameChips) {
    for (const text of alternative.stored) uniquePush(sameChips.stored, text)
    return
  }
  draft.alternatives.push(alternative)
}

export function parseNumeric(value: string | number): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const numeric = Number(match[0])
  return Number.isFinite(numeric) ? numeric : null
}

export function splitMaterials(text: string): RefinementChip[] {
  const source = text.trim()
  if (!source || source === '—') return []
  const usable = (source.split(/\+\d+\s*alt/i)[0] ?? source).trim()
  const chips: RefinementChip[] = []
  if (/^\d+\s*[×xX]/.test(usable)) {
    const pattern = /(\d+)\s*[×xX]\s*/g
    const marks = [...usable.matchAll(pattern)]
    marks.forEach((mark, index) => {
      const start = (mark.index ?? 0) + mark[0].length
      const end = marks[index + 1]?.index ?? usable.length
      const name = usable.slice(start, end).trim()
      if (/[A-Za-z]/.test(name)) chips.push({ quantity: `${mark[1]}×`, name, icon: null })
    })
    return chips
  }
  const pattern = /[×xX](\d+)/g
  let last = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(usable))) {
    const name = usable.slice(last, match.index).trim()
    last = match.index + match[0].length
    if (/[A-Za-z]/.test(name)) chips.push({ quantity: `x${match[1]}`, name, icon: null })
  }
  return chips
}

export function tokensForLevel(tokens: string[], level: number, labels: string[], levelLabels: Set<string>): string[] {
  const wanted = new Set(labels.map((label) => label.trim()).filter((label) => levelLabels.has(label) || label === `+${level}` || label === String(level)))
  wanted.add(`+${level}`)
  if (levelLabels.has(String(level))) wanted.add(String(level))
  const markers = levelLabels.size > 0 ? levelLabels : wanted
  let start = -1
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index] ?? ''
    if (wanted.has(token) && markers.has(token)) {
      start = index + 1
      break
    }
  }
  if (start < 0) return []
  const collected: string[] = []
  for (let index = start; index < tokens.length; index += 1) {
    const token = tokens[index] ?? ''
    if (markers.has(token) && !wanted.has(token)) break
    collected.push(token)
  }
  return collected
}

export function readChip(tokens: string[], index: number): { chip: RefinementChip; next: number } | null {
  const token = tokens[index] ?? ''
  const combined = token.match(/^(.+?)\s*[×xX]\s*(\d+)$/) ?? token.match(/^(\d+)\s*[×xX]\s*(.+)$/)
  const next = tokens[index + 1] ?? ''
  if (combined && /[A-Za-z]/.test(combined[1] ?? '') && /[A-Za-z]/.test(combined[2] ?? '') === false) {
    return { chip: { quantity: `x${combined[2]}`, name: (combined[1] ?? '').trim(), icon: null }, next: index + 1 }
  }
  if (combined && /^\d+$/.test(combined[1] ?? '') && /[A-Za-z]/.test(combined[2] ?? '')) {
    return { chip: { quantity: `${combined[1]}×`, name: (combined[2] ?? '').trim(), icon: null }, next: index + 1 }
  }
  if (QUANTITY_TOKEN.test(token) && /[A-Za-z]/.test(next) && !QUANTITY_TOKEN.test(next) && !LEVEL_TOKEN.test(next)) {
    return { chip: { quantity: token, name: next, icon: null }, next: index + 2 }
  }
  if (/[A-Za-z]/.test(token) && QUANTITY_TOKEN.test(next) && !QUANTITY_TOKEN.test(token)) {
    return { chip: { quantity: next, name: token, icon: null }, next: index + 2 }
  }
  return null
}

export function chipsFromTokens(tokens: string[]): { materials: RefinementChip[]; alternatives: RefinementAlternativeView[] } {
  const materials: RefinementChip[] = []
  const alternatives: RefinementAlternativeView[] = []
  const hasOr = tokens.some((token) => /^or$/i.test(token.trim()))
  let index = 0
  let altLabel = ''
  let inAlt = false
  let option: RefinementChip[] = []
  const flushOption = () => {
    if (!inAlt && option.length === 0) return
    if (option.length > 0 || altLabel) alternatives.push({ label: altLabel, chips: option, stored: [] })
    option = []
  }
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    if (/\balt\b/i.test(token)) {
      flushOption()
      altLabel = token
      inAlt = true
      index += 1
      continue
    }
    if (/^or$/i.test(token.trim())) {
      flushOption()
      inAlt = true
      index += 1
      continue
    }
    const parsed = readChip(tokens, index)
    if (!parsed) {
      index += 1
      continue
    }
    if (inAlt) {
      option.push(parsed.chip)
      if (!hasOr && option.length === 1) {
        flushOption()
        inAlt = false
      }
    } else materials.push(parsed.chip)
    index = parsed.next
  }
  flushOption()
  return { materials, alternatives }
}

const VALUE_TOKEN = /^(?:[+-]?\d[\d,]*(?:\.\d+)?%?|Lv\.?\s*\d+)$/i

export function splitStoredStat(text: string, labels: string[]): { label: string; value: string } | null {
  const source = text.trim()
  if (!source) return null
  const ordered = [...labels].sort((left, right) => right.length - left.length)
  for (const label of ordered) {
    if (source === label) return { label, value: '' }
    if (source.startsWith(`${label}:`)) return { label, value: source.slice(label.length + 1).trim() }
    if (source.startsWith(`${label} `)) return { label, value: source.slice(label.length).trim() }
  }
  const perk = source.match(/^([A-Za-z][A-Za-z0-9'’+\- ]*?)\s+(Lv\.?\s*\d+|[+-]\d+(?:\.\d+)?%?)$/)
  if (perk?.[1] && perk[2]) return { label: perk[1].trim(), value: perk[2].trim() }
  return null
}

export function splitValueAndRest(value: string): { value: string; rest: string } {
  const match = value.trim().match(/^(Lv\.?\s*\d{1,2}(?!\d)|[+-]?\d[\d,]*(?:\.\d+)?%|[-+]?\d[\d,]*(?:\.\d+)?)(.*)$/i)
  if (!match?.[1]) return { value: '', rest: value.trim() }
  return { value: match[1].trim(), rest: (match[2] ?? '').trim() }
}

export function perkStat(text: string, labels: string[]): { label: string; value: string } | null {
  const source = text.trim()
  if (!source || !/[A-Za-z%]/.test(source)) return null
  const split = splitStoredStat(source, labels)
  if (split?.value) return split
  return { label: source, value: '' }
}

export function parseStatText(text: string, labels: string[]): Array<{ label: string; value: string }> {
  const source = text.replace(/^refinement\b/i, '').replace(/^\+\d+\b/, '').trim()
  if (!source) return []
  const ordered = [...labels].filter(Boolean).sort((left, right) => right.length - left.length)
  const hits: Array<{ index: number; label: string }> = []
  for (const label of ordered) {
    let from = 0
    while (from < source.length) {
      const index = source.indexOf(label, from)
      if (index < 0) break
      const before = index === 0 ? '' : source[index - 1] ?? ''
      const after = source[index + label.length] ?? ''
      const boundaryBefore = index === 0 || !/[A-Za-z]/.test(before)
      const rest = source.slice(index + label.length)
      const boundaryAfter = after === '' || !/[A-Za-z]/.test(after) || /^(?:Lv\.?|\d|:)/i.test(rest)
      if (boundaryBefore && boundaryAfter && !hits.some((hit) => index < hit.index + hit.label.length && index + label.length > hit.index)) {
        hits.push({ index, label })
      }
      from = index + label.length
    }
  }
  hits.sort((left, right) => left.index - right.index)
  const stats: Array<{ label: string; value: string }> = []
  if (hits.length === 0) {
    const perk = perkStat(source, labels)
    return perk ? [perk] : []
  }
  let consumedUntil = 0
  hits.forEach((hit, index) => {
    const before = source.slice(consumedUntil, hit.index).trim()
    if (before && !/^(?:Lv\.?\s*\d+|[+-]?\d[\d,]*(?:\.\d+)?%?)$/i.test(before)) {
      const perk = perkStat(before, labels)
      if (perk) stats.push(perk)
    }
    const afterStart = hit.index + hit.label.length
    const afterEnd = hits[index + 1]?.index ?? source.length
    const after = source.slice(afterStart, afterEnd).replace(/^[:\s]+/, '').trim()
    const trailing = splitValueAndRest(after)
    if (trailing.value) stats.push({ label: hit.label, value: trailing.value })
    if (trailing.rest) {
      const perk = perkStat(trailing.rest, labels)
      if (perk) stats.push(perk)
    }
    consumedUntil = afterEnd
  })
  return stats.filter((stat) => stat.label)
}

export function statsFromTokens(tokens: string[], labels: string[]): Array<{ label: string; value: string }> {
  const stats: Array<{ label: string; value: string }> = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    if (/\balt\b/i.test(token) || /^or$/i.test(token) || QUANTITY_TOKEN.test(token) || readChip(tokens, index)) break
    if (labels.includes(token) && VALUE_TOKEN.test(next)) {
      stats.push({ label: token, value: next })
      index += 2
      continue
    }
    const combined = splitStoredStat(token, labels)
    if (combined?.value) {
      stats.push(combined)
      index += 1
      continue
    }
    if (/[A-Za-z]/.test(token) && !VALUE_TOKEN.test(token) && VALUE_TOKEN.test(next) && !QUANTITY_TOKEN.test(next)) {
      stats.push({ label: token, value: next })
      index += 2
      continue
    }
    if (/[A-Za-z]/.test(token) && !VALUE_TOKEN.test(token) && !/^(refinement|level|stats|materials|price|fusion)$/i.test(token)) {
      const perk = perkStat(token, labels)
      if (perk) stats.push(perk)
    }
    index += 1
  }
  return stats
}

export function statsFromLooseTokens(tokens: string[], labels: string[]): Array<{ label: string; value: string }> {
  const stats: Array<{ label: string; value: string }> = []
  let index = 0
  while (index < tokens.length) {
    const token = (tokens[index] ?? '').trim()
    const next = (tokens[index + 1] ?? '').trim()
    if (!token || /^refinement$/i.test(token) || /^\+\d+$/.test(token)) {
      index += 1
      continue
    }
    if (VALUE_TOKEN.test(token) && labels.includes(next)) {
      stats.push({ label: next, value: token })
      index += 2
      continue
    }
    if (labels.includes(token) && VALUE_TOKEN.test(next)) {
      stats.push({ label: token, value: next })
      index += 2
      continue
    }
    const combined = splitStoredStat(token, labels)
    if (combined?.value) {
      stats.push(combined)
      index += 1
      continue
    }
    const perk = perkStat(token, labels)
    if (perk) stats.push(perk)
    index += 1
  }
  return stats
}

export function addParsedStats(draft: LevelDraft, stats: Array<{ label: string; value: string }>) {
  for (const stat of stats) addStat(draft, stat.label, stat.value, parseNumeric(stat.value))
}

export function parseLooseMaterials(text: string): RefinementChip[] {
  const source = text.trim()
  if (!source || source === '—') return []
  const leading = source.match(/^[×xX]\s*(\d+)\s+(.+)$/)
  if (leading?.[1] && leading[2] && !/[×xX]\s*\d+/.test(leading[2])) {
    return [{ quantity: `x${leading[1]}`, name: leading[2].trim(), icon: null }]
  }
  const counted = source.match(/^(\d+)\s*[×xX]\s+(.+)$/)
  if (counted?.[1] && counted[2] && !/\d+\s*[×xX]/.test(counted[2])) {
    return [{ quantity: `${counted[1]}×`, name: counted[2].trim(), icon: null }]
  }
  const trailing = source.match(/^(.+?)\s+[×xX]\s*(\d+)$/)
  if (trailing?.[1] && trailing[2] && /[A-Za-z]/.test(trailing[1]) && !/[×xX]\s*\d+/.test(trailing[1])) {
    return [{ quantity: `x${trailing[2]}`, name: trailing[1].trim(), icon: null }]
  }
  return splitMaterials(source)
}

export function chipVisible(chips: RefinementChip[], chip: RefinementChip): boolean {
  return chips.some(
    (entry) => compact(entry.name) === compact(chip.name) && quantityNumber(entry.quantity) === quantityNumber(chip.quantity),
  )
}

export function materialTextCovered(text: string, view: Pick<RefinementLevelView, 'materials' | 'alternatives'>): boolean {
  const source = text.trim()
  if (!source) return true
  const altSplit = source.split(/(\+\d+\s*alt)/i)
  const materialPart = altSplit[0] ?? source
  const materials = parseLooseMaterials(materialPart)
  if (materials.length === 0 && !/\balt\b/i.test(source) && !/^or$/i.test(source)) return false
  if (materials.some((chip) => !chipVisible(view.materials, chip) && !view.alternatives.some((alternative) => chipVisible(alternative.chips, chip)))) {
    return false
  }
  if (!/\balt\b/i.test(source)) return materials.length > 0
  const altBits = source.split(/\+\d+\s*alt/i).slice(1)
  const altChips = altBits.flatMap((bit) => bit.split(/\bor\b/i).flatMap((part) => parseLooseMaterials(part)))
  return altChips.length > 0 && altChips.every((chip) => view.alternatives.some((alternative) => chipVisible(alternative.chips, chip)) || chipVisible(view.materials, chip))
}

function formatRefinementStatValue(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return trimmed
  const numeric = parseNumeric(trimmed)
  if (numeric != null && /^-?[\d,]+(?:\.\d+)?$/.test(trimmed.replace(/\s/g, ''))) {
    return trimNumber(numeric)
  }
  return formatUserFacingCopy(trimmed)
}

export function humanizeRefinementStatLine(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) return trimmed
  const shipWithLevel = trimmed.match(/^(.+Level_Ship)(\d+)$/i)
  if (shipWithLevel?.[1] && shipWithLevel[2]) {
    return `${humanizeStoredStatLabel(shipWithLevel[1])} ${shipWithLevel[2]}`
  }
  if (/level_ship/i.test(trimmed)) return formatUserFacingCopy(humanizeStoredStatLabel(trimmed))
  return formatUserFacingCopy(trimmed)
}

export function statTextCovered(text: string, stats: RefinementStatView[], _labels: string[]): boolean {
  let rest = factKey(text.replace(/^refinement\b/i, ''))
  const phrases = stats.flatMap((stat) => [stat.label + stat.value, stat.value + stat.label, stat.label, stat.value].filter(Boolean))
  phrases.sort((left, right) => factKey(right).length - factKey(left).length)
  for (const phrase of phrases) {
    const key = factKey(phrase)
    if (key.length > 1) rest = rest.split(key).join('')
  }
  return rest.replace(/[^a-z0-9%]/g, '') === ''
}

export function extraCovered(text: string, view: RefinementLevelView, labels: string[]): boolean {
  const source = text.trim()
  if (!source) return true
  if (levelNumber(source) === view.level) return true
  let rest = factKey(source.replace(/^refinement\b/i, ''))
  rest = rest.replace(factKey(`+${view.level}`), '').replace(new RegExp(`^${view.level}`), '').replace(new RegExp(`${view.level}$`), '')
  const phrases = view.stats.flatMap((stat) => {
    const values = [stat.value, ...stat.stored].filter(Boolean)
    if (values.length === 0) return [stat.label]
    return values.flatMap((value) => [`${stat.label}${value}`, `${value}${stat.label}`, stat.label, value])
  })
  phrases.sort((left, right) => factKey(right).length - factKey(left).length)
  for (const phrase of phrases) {
    const key = factKey(phrase)
    if (key) rest = rest.split(key).join('')
  }
  if (!rest) return true
  return statTextCovered(source.replace(/^refinement\b/i, '').replace(new RegExp(`^\\+?${view.level}\\b`), '').trim(), view.stats, labels)
}

export function presentLevel(view: RefinementLevelView, labels: string[], iconForName: (name: string) => string | null): RefinementLevelView {
  const stats = view.stats.map((stat) => ({
    ...stat,
    label: humanizeStoredStatLabel(stat.label),
    value: formatRefinementStatValue(stat.value),
    stored: stat.stored.map((entry) => formatRefinementStatValue(entry)),
  }))
  const materials = view.materials.map((chip) => ({ ...chip }))
  const alternatives = view.alternatives.map((alternative) => ({
    ...alternative,
    chips: alternative.chips.map((chip) => ({ ...chip })),
    stored: [...alternative.stored],
  }))
  const ensureChip = (chip: RefinementChip) => {
    if (chipVisible(materials, chip) || alternatives.some((alternative) => chipVisible(alternative.chips, chip))) return
    materials.push({ ...chip, icon: chip.icon ?? resolveIcon(chip.name, iconForName) })
  }

  for (const text of view.materialText) {
    const altSplit = text.split(/\+\d+\s*alt/i)
    for (const chip of parseLooseMaterials(altSplit[0] ?? text)) ensureChip(chip)
  }

  const statText = view.statText
    .map((text) => humanizeRefinementStatLine(text))
    .filter((text, index, list) => list.indexOf(text) === index)
    .filter((text) => !statTextCovered(text, stats, labels))
  const materialText = view.materialText.filter((text) => !materialTextCovered(text, { materials, alternatives }))
  const materialSets = view.materialSets.map((entry) => ({
    chips: entry.chips,
    stored: entry.stored.filter((text) => !materialTextCovered(text, { materials, alternatives })),
  }))
  const shownAlternatives = alternatives.map((alternative) => ({
    ...alternative,
    stored: alternative.stored.filter((text) => {
      const chips = parseLooseMaterials(text.replace(/^.*?:\s*/, ''))
      if (chips.length > 0 && chips.every((chip) => chipVisible(alternative.chips, chip))) return false
      return !materialTextCovered(text, { materials, alternatives }) && factKey(text) !== factKey(`${view.label} ${alternative.label}`)
    }),
  }))

  const storedLevels = view.extra.filter((text) => levelNumber(text) === view.level)
  const notes: RefinementNote[] = []
  const extra: string[] = []
  const draftView: RefinementLevelView = {
    ...view,
    stats,
    materials,
    alternatives: shownAlternatives,
    storedLevels,
    notes,
  }
  for (const text of view.extra) {
    if (storedLevels.includes(text) || extraCovered(text, draftView, labels)) continue
    uniquePush(extra, text)
    notes.push({ label: 'Stats', text })
  }

  return {
    ...draftView,
    statText,
    materialText,
    materialSets,
    extra,
    notes,
  }
}

export function materialSignature(text: string): string | null {
  const chips = splitMaterials(text)
  if (chips.length !== 1 || !chips[0]) return null
  return `${compact(chips[0].name)}|${quantityNumber(chips[0].quantity)}`
}

export function chipSignature(chip: RefinementChip): string {
  return `${compact(chip.name)}|${quantityNumber(chip.quantity)}`
}

export function setSignature(chips: RefinementChip[]): string {
  return chips.map(chipSignature).sort().join(',')
}

export function rememberMaterialSet(draft: LevelDraft, chips: RefinementChip[], stored: string) {
  if (chips.length === 0) return
  const signature = setSignature(chips)
  const existing = draft.materialSets.find((entry) => entry.signature === signature)
  if (existing) {
    uniquePush(existing.stored, stored)
    return
  }
  draft.materialSets.push({ signature, chips, stored: stored.trim() ? [stored.trim()] : [] })
}
