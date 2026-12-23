import { formatMetricValue } from './format.ts'
import type { ItemRecord, MetricDefinition, RestoredSection } from './types.ts'

export interface RefinementChip {
  quantity: string
  name: string
  icon: string | null
}

export interface RefinementStatView {
  label: string
  value: string
  delta: string | null
  stored: string[]
}

export interface RefinementAlternativeView {
  label: string
  chips: RefinementChip[]
  stored: string[]
}

export interface RefinementNote {
  label: string
  text: string
}

export interface RefinementLevelView {
  level: number
  label: string
  reachedFrom: string | null
  stats: RefinementStatView[]
  statText: string[]
  materials: RefinementChip[]
  materialText: string[]
  materialSets: Array<{ chips: RefinementChip[]; stored: string[] }>
  alternatives: RefinementAlternativeView[]
  priceLabel: string
  price: string | null
  extra: string[]
  storedLevels: string[]
  notes: RefinementNote[]
}

export interface RefinementCurve {
  label: string
  range: string
  values: Array<number | null>
  price: boolean
}

export interface RefinementViewModel {
  kind: 'none' | 'single' | 'gauge'
  singleLabel: string
  singleText: string[]
  minLevel: number
  maxLevel: number
  levels: RefinementLevelView[]
  curves: RefinementCurve[]
  altLevels: number[]
  artifactLevel: number | null
  leftover: string[]
  leftoverNotes: RefinementNote[]
}

interface LevelDraft {
  level: number
  labels: string[]
  stats: Map<string, { value: string; numeric: number | null; stored: string[] }>
  statText: string[]
  materials: RefinementChip[]
  materialKeys: Set<string>
  materialText: string[]
  rawMaterials: string[]
  materialSets: Array<{ signature: string; chips: RefinementChip[]; stored: string[] }>
  alternatives: RefinementAlternativeView[]
  priceLabel: string
  prices: string[]
  extra: string[]
}

const LEVEL_TOKEN = /^\+?\d+$/
const QUANTITY_TOKEN = /^(?:\d+\s*[×xX]|[×xX]\s*\d+)$/

function resolveIcon(name: string, iconForName: (name: string) => string | null): string | null {
  return iconForName(name) ?? iconForName(name.replace(/\s*\(\+\d+\)\s*$/, ''))
}

function compact(value: string): string {
  return value.replace(/\s+/g, '').replace(/[×xX]/g, 'x').replace(/[’']/g, "'").toLowerCase()
}

function factKey(value: string): string {
  return compact(value).replace(/[.,:]/g, '')
}

function sameFact(left: string, right: string): boolean {
  return factKey(left) === factKey(right)
}

function uniquePush(list: string[], value: string) {
  const text = value.trim()
  if (!text || text === '—' || text === '-') return
  if (list.some((entry) => entry === text)) return
  list.push(text)
}

function levelNumber(label: string): number | null {
  const match = label.trim().match(/^\+?(\d+)$/)
  if (!match) return null
  return Number(match[1])
}

function levelLabel(level: number, stored: string[]): string {
  const plus = stored.find((label) => label.startsWith('+'))
  return plus ?? stored[0] ?? `+${level}`
}

function isRefinementSection(section: RestoredSection): boolean {
  return /^refinement\b/i.test(section.title.trim())
}

function draftFor(levels: Map<number, LevelDraft>, level: number): LevelDraft {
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

function addStat(draft: LevelDraft, label: string, value: string, numeric: number | null) {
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

function chipKey(chip: RefinementChip): string {
  return `${compact(chip.quantity)}|${compact(chip.name)}`
}

function quantityNumber(quantity: string): string {
  return quantity.replace(/[^\d.]/g, '')
}

function addChip(draft: LevelDraft, chip: RefinementChip) {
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

function addAlternative(draft: LevelDraft, alternative: RefinementAlternativeView) {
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

function parseNumeric(value: string): number | null {
  const match = value.replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)
  if (!match) return null
  const numeric = Number(match[0])
  return Number.isFinite(numeric) ? numeric : null
}

function splitMaterials(text: string): RefinementChip[] {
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

function tokensForLevel(tokens: string[], level: number, labels: string[], levelLabels: Set<string>): string[] {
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

function readChip(tokens: string[], index: number): { chip: RefinementChip; next: number } | null {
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

function chipsFromTokens(tokens: string[]): { materials: RefinementChip[]; alternatives: RefinementAlternativeView[] } {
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

function splitStoredStat(text: string, labels: string[]): { label: string; value: string } | null {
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

function splitValueAndRest(value: string): { value: string; rest: string } {
  const match = value.trim().match(/^(Lv\.?\s*\d{1,2}(?!\d)|[+-]?\d[\d,]*(?:\.\d+)?%|[-+]?\d[\d,]*(?:\.\d+)?)(.*)$/i)
  if (!match?.[1]) return { value: '', rest: value.trim() }
  return { value: match[1].trim(), rest: (match[2] ?? '').trim() }
}

function perkStat(text: string, labels: string[]): { label: string; value: string } | null {
  const source = text.trim()
  if (!source || !/[A-Za-z%]/.test(source)) return null
  const split = splitStoredStat(source, labels)
  if (split?.value) return split
  return { label: source, value: '' }
}

function parseStatText(text: string, labels: string[]): Array<{ label: string; value: string }> {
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

function statsFromTokens(tokens: string[], labels: string[]): Array<{ label: string; value: string }> {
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

function statsFromLooseTokens(tokens: string[], labels: string[]): Array<{ label: string; value: string }> {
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

function addParsedStats(draft: LevelDraft, stats: Array<{ label: string; value: string }>) {
  for (const stat of stats) addStat(draft, stat.label, stat.value, parseNumeric(stat.value))
}

function parseLooseMaterials(text: string): RefinementChip[] {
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

function chipVisible(chips: RefinementChip[], chip: RefinementChip): boolean {
  return chips.some(
    (entry) => compact(entry.name) === compact(chip.name) && quantityNumber(entry.quantity) === quantityNumber(chip.quantity),
  )
}

function materialTextCovered(text: string, view: Pick<RefinementLevelView, 'materials' | 'alternatives'>): boolean {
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

function statTextCovered(text: string, stats: RefinementStatView[], _labels: string[]): boolean {
  let rest = factKey(text.replace(/^refinement\b/i, ''))
  const phrases = stats.flatMap((stat) => [stat.label + stat.value, stat.value + stat.label, stat.label, stat.value].filter(Boolean))
  phrases.sort((left, right) => factKey(right).length - factKey(left).length)
  for (const phrase of phrases) {
    const key = factKey(phrase)
    if (key.length > 1) rest = rest.split(key).join('')
  }
  return rest.replace(/[^a-z0-9%]/g, '') === ''
}

function extraCovered(text: string, view: RefinementLevelView, labels: string[]): boolean {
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

function presentLevel(view: RefinementLevelView, labels: string[], iconForName: (name: string) => string | null): RefinementLevelView {
  const stats = view.stats.map((stat) => ({ ...stat, stored: [...stat.stored] }))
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

  const statText = view.statText.filter((text) => !statTextCovered(text, stats, labels))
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

function materialSignature(text: string): string | null {
  const chips = splitMaterials(text)
  if (chips.length !== 1 || !chips[0]) return null
  return `${compact(chips[0].name)}|${quantityNumber(chips[0].quantity)}`
}

function chipSignature(chip: RefinementChip): string {
  return `${compact(chip.name)}|${quantityNumber(chip.quantity)}`
}

function setSignature(chips: RefinementChip[]): string {
  return chips.map(chipSignature).sort().join(',')
}

function rememberMaterialSet(draft: LevelDraft, chips: RefinementChip[], stored: string) {
  if (chips.length === 0) return
  const signature = setSignature(chips)
  const existing = draft.materialSets.find((entry) => entry.signature === signature)
  if (existing) {
    uniquePush(existing.stored, stored)
    return
  }
  draft.materialSets.push({ signature, chips, stored: stored.trim() ? [stored.trim()] : [] })
}

export function buildRefinementView(
  item: ItemRecord,
  metricsByKey: Map<string, MetricDefinition>,
  iconForName: (name: string) => string | null,
): RefinementViewModel {
  const levels = new Map<number, LevelDraft>()
  const leftover: string[] = []
  const statLabels = [
    ...new Set([
      ...[...metricsByKey.values()].map((metric) => metric.label),
      'Attack',
      'Attack Speed',
      'Critical Rate',
      'Defense',
      'Guard Rate',
      'Movement Speed',
      'Ice Resistance',
      'Stamina Cost',
      'Stamina Regen',
      'Stamina Siphon',
    ]),
  ]

  for (const entry of item.refinement) {
    const draft = draftFor(levels, entry.level)
    uniquePush(draft.labels, `+${entry.level}`)
    for (const [key, value] of Object.entries(entry.stats)) {
      const definition = metricsByKey.get(key)
      addStat(draft, definition?.label ?? key, formatMetricValue(value, definition?.unit ?? 'flat'), value)
    }
    if (entry.price != null) uniquePush(draft.prices, entry.price.toLocaleString('en-US'))
    const structured = entry.materials.map((material) => ({
      quantity: `${material.quantity}×`,
      name: material.name,
      icon: resolveIcon(material.name, iconForName),
    }))
    rememberMaterialSet(draft, structured, '')
    for (const chip of structured) addChip(draft, chip)
  }

  for (const alternative of item.refinementAlternatives) {
    const level = levelNumber(alternative.label.split(' ')[0] ?? '')
    if (level == null) {
      uniquePush(leftover, [alternative.label, alternative.text].filter(Boolean).join(' '))
      continue
    }
    const draft = draftFor(levels, level)
    const parts = alternative.label.split(' ').filter(Boolean)
    const altLabel = parts.slice(1).join(' ') || parts[0] || ''
    const quantityMatch = alternative.text.match(/^(\S+)\s+(.+)$/)
    const chipName = quantityMatch?.[2] ?? alternative.text
    const chip = quantityMatch
      ? { quantity: quantityMatch[1] ?? '', name: chipName, icon: resolveIcon(chipName, iconForName) }
      : { quantity: '', name: alternative.text, icon: resolveIcon(alternative.text, iconForName) }
    addAlternative(draft, {
      label: altLabel,
      chips: chip.name ? [chip] : [],
      stored: [[alternative.label, alternative.text].filter(Boolean).join(': ')],
    })
  }

  for (const section of item.sections) {
    if (section.title.trim() === 'Stats' && section.lineTokens[0]?.trim() === 'Refinement') {
      const level = levelNumber(section.lineTokens[1] ?? '')
      const text = section.lines.join(' ').trim() || section.lineTokens.join(' ')
      if (level == null) uniquePush(leftover, text)
      else {
        const draft = draftFor(levels, level)
        uniquePush(draft.extra, text)
        addParsedStats(draft, statsFromLooseTokens(section.lineTokens, statLabels))
      }
      continue
    }
    if (!isRefinementSection(section)) continue

    const usedTokens = new Set<string>()
    const levelLabels = new Set(
      section.tables.flatMap((table) => table.rows.map((row) => (row.cells[0] ?? '').trim()).filter((label) => levelNumber(label) != null)),
    )
    for (const table of section.tables) {
      let previousMaterials = ''
      for (const row of table.rows) {
        const mobile = (row.rowClass ?? '').includes('mat-row-mobile')
        if (mobile) {
          const cell = row.cells.join('')
          if (previousMaterials && compact(cell) === compact(previousMaterials)) continue
          if (cell.trim()) uniquePush(leftover, cell)
          continue
        }
        const level = levelNumber(row.cells[0] ?? '')
        if (level == null) {
          uniquePush(leftover, row.cells.filter(Boolean).join(' '))
          continue
        }
        const draft = draftFor(levels, level)
        uniquePush(draft.labels, row.cells[0] ?? '')
        table.headers.forEach((header, index) => {
          const cell = row.cells[index] ?? ''
          const name = header.trim()
          if (!name || name === 'Level') return
          if (/^price$/i.test(name)) {
            draft.priceLabel = name
            uniquePush(draft.prices, cell)
            return
          }
          if (/material/i.test(name)) {
            previousMaterials = cell
            uniquePush(draft.rawMaterials, cell)
            const tokenBits = tokensForLevel(section.lineTokens, level, draft.labels, levelLabels)
            const fromTokens = chipsFromTokens(tokenBits)
            const fromCell = splitMaterials(cell)
            const parsed = fromCell.length >= fromTokens.materials.length ? fromCell : fromTokens.materials
            const tokenChips = fromTokens.materials.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) }))
            const cellChips = fromCell.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) }))
            rememberMaterialSet(draft, cellChips.length > 0 ? cellChips : tokenChips, cell)
            for (const chip of tokenChips) addChip(draft, chip)
            for (const chip of cellChips) addChip(draft, chip)
            for (const alternative of fromTokens.alternatives) {
              addAlternative(draft, {
                ...alternative,
                chips: alternative.chips.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) })),
              })
            }
            if (cell.trim() && cell.trim() !== '—' && parsed.length === 0) uniquePush(draft.materialText, cell)
            else if (
              cell.trim() &&
              compact(cell) !== compact(parsed.map((chip) => `${chip.quantity}${chip.name}`).join('')) &&
              compact(cell) !== compact(parsed.map((chip) => `${chip.name}${chip.quantity}`).join(''))
            ) {
              uniquePush(draft.materialText, cell)
            }
            return
          }
          if (/^stats\b/i.test(name) || /stats and perks/i.test(name)) {
            uniquePush(draft.statText, cell)
            const tokenStats = statsFromTokens(tokensForLevel(section.lineTokens, level, draft.labels, levelLabels), statLabels)
            addParsedStats(draft, tokenStats)
            if (tokenStats.length === 0) addParsedStats(draft, parseStatText(cell, statLabels))
            return
          }
          addStat(draft, name, cell, parseNumeric(cell))
        })
      }
    }

    for (const level of levels.keys()) {
      const draft = levels.get(level)
      if (!draft) continue
      const tokenBits = tokensForLevel(section.lineTokens, level, draft.labels, levelLabels)
      addParsedStats(draft, statsFromTokens(tokenBits, statLabels))
    }
    for (const token of section.lineTokens) usedTokens.add(token)
    for (const link of section.links) {
      const signature = materialSignature(link)
      const hosts = [...levels.values()].filter(
        (draft) =>
          draft.materials.some((chip) => chipSignature(chip) === signature || compact(`${chip.name}${chip.quantity}`) === compact(link) || compact(`${chip.quantity}${chip.name}`) === compact(link)) ||
          draft.alternatives.some((alternative) =>
            alternative.chips.some((chip) => chipSignature(chip) === signature || compact(`${chip.name}${chip.quantity}`) === compact(link) || compact(`${chip.quantity}${chip.name}`) === compact(link)),
          ) ||
          draft.materialText.some((text) => compact(text) === compact(link) || compact(text).includes(compact(link))),
      )
      if (hosts.length === 0) {
        uniquePush(leftover, link)
        continue
      }
      for (const draft of hosts) {
        const alreadyInTable = draft.rawMaterials.some((text) => compact(text).includes(compact(link))) ||
          draft.materialText.some((text) => compact(text).includes(compact(link))) ||
          draft.alternatives.some((alternative) => alternative.stored.some((text) => compact(text).includes(compact(link))) || alternative.chips.some((chip) => compact(`${chip.name}${chip.quantity}`) === compact(link) || compact(`${chip.quantity}${chip.name}`) === compact(link)))
        const alreadyChip = draft.materials.some((chip) => compact(`${chip.quantity}${chip.name}`) === compact(link) || compact(`${chip.name}${chip.quantity}`) === compact(link))
        if (!alreadyChip && !alreadyInTable) uniquePush(draft.materialText, link)
      }
    }
    if (section.tables.length === 0) {
      for (const line of section.lines) uniquePush(leftover, line)
    } else {
      const headers = new Set(section.tables.flatMap((table) => table.headers))
      for (const token of section.lineTokens) {
        if (headers.has(token) || LEVEL_TOKEN.test(token) || token === 'Materials' || token === 'Fusion') {
          if ((token === 'Materials' || token === 'Fusion') && !headers.has(token)) uniquePush(leftover, token)
        }
      }
    }
  }

  const ordered = [...levels.values()].sort((a, b) => a.level - b.level)
  if (ordered.length === 0) {
    return {
      kind: 'none',
      singleLabel: '',
      singleText: [],
      minLevel: 0,
      maxLevel: 0,
      levels: [],
      curves: [],
      altLevels: [],
      artifactLevel: null,
      leftover: [],
      leftoverNotes: [],
    }
  }

  const views: RefinementLevelView[] = ordered.map((draft, index) => {
    const previous = ordered[index - 1]
    const stats = [...draft.stats.entries()].map(([label, stat]) => {
      const previousStat = previous?.stats.get(label)
      let delta: string | null = null
      if (stat.numeric != null && previousStat?.numeric != null && stat.numeric !== previousStat.numeric) {
        const change = stat.numeric - previousStat.numeric
        delta = `${change > 0 ? '+' : ''}${change}`
      }
      return {
        label,
        value: stat.value,
        delta,
        stored: stat.stored.filter((text) => text !== stat.value),
      }
    })
    return {
      level: draft.level,
      label: levelLabel(draft.level, draft.labels),
      reachedFrom: previous ? levelLabel(previous.level, previous.labels) : null,
      stats,
      statText: draft.statText,
      materials: draft.materials.map((chip) => ({ ...chip, icon: chip.icon ?? resolveIcon(chip.name, iconForName) })),
      materialText: draft.materialText,
      materialSets: draft.materialSets.map((entry) => ({
        chips: entry.chips.map((chip) => ({ ...chip, icon: chip.icon ?? resolveIcon(chip.name, iconForName) })),
        stored: entry.stored,
      })),
      alternatives: draft.alternatives,
      priceLabel: draft.priceLabel,
      price: draft.prices[0] ?? null,
      extra: [...draft.prices.slice(1), ...draft.extra, ...draft.labels.filter((label) => label !== levelLabel(draft.level, draft.labels))],
      storedLevels: [],
      notes: [],
    }
  }).map((view) => presentLevel(view, statLabels, iconForName))

  const only = views.length === 1 && views[0]?.level === 0
  if (only && views[0]) {
    const single = views[0]
    return {
      kind: 'single',
      singleLabel: single.label,
      singleText: [
        ...single.stats.map((stat) => `${stat.label} ${stat.value}`.trim()),
        ...single.statText,
        ...single.materials.map((chip) => `${chip.quantity} ${chip.name}`.trim()),
        ...single.materialText,
        ...single.alternatives.flatMap((alternative) => [alternative.label, ...alternative.chips.map((chip) => `${chip.quantity} ${chip.name}`.trim()), ...alternative.stored]),
        single.price ? `${single.priceLabel} ${single.price}` : '',
        ...single.extra,
      ].filter((text) => text.trim()),
      minLevel: 0,
      maxLevel: 0,
      levels: views,
      curves: [],
      altLevels: [],
      artifactLevel: null,
      leftover,
      leftoverNotes: leftover.map((text) => ({ label: levelNumber(text) != null ? 'Level' : '', text })),
    }
  }

  const curveLabels = [...new Set(views.flatMap((level) => level.stats.filter((stat) => parseNumeric(stat.value) != null).map((stat) => stat.label)))]
  const curves: RefinementCurve[] = curveLabels.map((label) => {
    const values = views.map((level) => level.stats.find((stat) => stat.label === label)?.value ?? null).map((value) => (value == null ? null : parseNumeric(value)))
    const present = views.flatMap((level) => {
      const stat = level.stats.find((entry) => entry.label === label)
      return stat ? [stat.value] : []
    })
    return {
      label,
      range: present.length > 1 ? `${present[0]} → ${present[present.length - 1]}` : (present[0] ?? ''),
      values,
      price: false,
    }
  })
  if (curves.length === 0) {
    const values = views.map((level) => parseNumeric(level.statText[0] ?? ''))
    if (values.some((value) => value != null)) {
      curves.push({
        label: 'Stats',
        range: views.find((level) => level.statText[0])?.statText[0] ?? '',
        values,
        price: false,
      })
    }
  }
  const prices = views.map((level) => (level.price ? parseNumeric(level.price) : null))
  if (prices.some((value) => value != null)) {
    const shown = views.flatMap((level) => (level.price ? [level.price] : []))
    curves.push({
      label: views.find((level) => level.priceLabel)?.priceLabel ?? 'Price',
      range: shown.length > 1 ? `${shown[0]} → ${shown[shown.length - 1]}` : (shown[0] ?? ''),
      values: prices,
      price: true,
    })
  }

  const artifactLevel =
    views.find((level) => level.materials.some((chip) => /abyss artifact/i.test(chip.name)) || level.materialText.some((text) => /abyss artifact/i.test(text)))
      ?.level ?? null

  return {
    kind: 'gauge',
    singleLabel: '',
    singleText: [],
    minLevel: views[0]?.level ?? 0,
    maxLevel: views[views.length - 1]?.level ?? 0,
    levels: views,
    curves,
    altLevels: views.filter((level) => level.alternatives.length > 0).map((level) => level.level),
    artifactLevel,
    leftover,
    leftoverNotes: leftover.map((text) => ({ label: levelNumber(text) != null ? 'Level' : '', text })),
  }
}
