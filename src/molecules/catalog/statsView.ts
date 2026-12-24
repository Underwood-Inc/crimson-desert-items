import type { RestoredSection } from '../../atoms/restoredTypes.ts'
import { formatUserFacingCopy, humanizeStoredStatLabel } from './presentationCopy.ts'

export interface StatsChip {
  label: string
  value: string
  stored: string
}

export interface StatsPresentation {
  chips: StatsChip[]
  storedLines: string[]
  unsplittable: boolean
  sourceLines: string[]
}

const VALUE_TOKEN = /^(?:Lv\.?\s*[+-]?\d+|[+-]?\d[\d,]*(?:\.\d+)?%?)$/i
const ARROW_TOKEN = '→'
const KNOWN_STAT_LABELS = [
  'Attack Speed',
  'Critical Rate',
  'Movement Speed',
  'Guard Rate',
  'Lightning Resistance',
  'Ice Resistance',
  'Fire Resistance',
  'Stamina Siphon',
  'Stamina Cost',
  'Stamina Regen',
  'Spirit Siphon',
  'Spirit Cost',
  'Health Siphon',
  'Breath Siphon',
  'Attack',
  'Defense',
  'Handling',
  'Acceleration',
]

function isValue(token: string): boolean {
  return VALUE_TOKEN.test(token.trim())
}

function isArrow(token: string): boolean {
  return token.trim() === ARROW_TOKEN
}

function isProse(token: string): boolean {
  const text = token.trim()
  if (!text) return true
  if (/[{}]/.test(text)) return true
  if (/[.!?]$/.test(text)) return true
  if (/:/.test(text)) return true
  if (/^(?:press|hold|required|consumes|this|it |grants|when|once|if |use |look |successful|these|the |you |each |only |mined|logged|gives|allows|wearing|closing|their|block|finish|targets|deals|using|its |a )/i.test(text)) {
    return true
  }
  if (text.startsWith('- ')) return true
  return text.split(/\s+/).length > 6
}

function isShortLabel(token: string): boolean {
  const text = token.trim()
  if (!text || isValue(text) || isArrow(text) || isProse(text)) return false
  if (splitCombined(text)) return false
  if (/\d/.test(text)) return false
  return /[A-Za-z]/.test(text)
}

function formatStatValue(value: string): string {
  return formatUserFacingCopy(value)
}

function formatStatLabel(label: string): string {
  return humanizeStoredStatLabel(label)
}

function splitCombined(token: string): StatsChip | null {
  const text = token.trim()
  if (!text || isProse(text)) return null
  const level = text.match(/^(.+?)\s+(Lv\.?\s*[+-]?\d+)$/i)
  if (level?.[1] && level[2] && isShortName(level[1])) {
    return { label: formatStatLabel(level[1]), value: formatStatValue(level[2]), stored: text }
  }
  const signed = text.match(/^(.+?)\s+([+-]\d[\d,]*(?:\.\d+)?%?)$/)
  if (signed?.[1] && signed[2] && isShortName(signed[1])) {
    return { label: formatStatLabel(signed[1]), value: formatStatValue(signed[2]), stored: text }
  }
  const percent = text.match(/^(.+?)\s+(\d+(?:\.\d+)?%)$/)
  if (percent?.[1] && percent[2] && isShortName(percent[1])) {
    return { label: formatStatLabel(percent[1]), value: formatStatValue(percent[2]), stored: text }
  }
  const amount = text.match(/^([A-Z][\w'’+\-]*(?: [A-Z0-9][\w'’+\-]*){0,3})\s+(\d+)$/)
  if (amount?.[1] && amount[2]) {
    return { label: formatStatLabel(amount[1]), value: formatStatValue(amount[2]), stored: text }
  }
  return null
}

function isShortName(text: string): boolean {
  const name = text.trim()
  if (!name || isProse(name) || isValue(name)) return false
  return name.split(/\s+/).length <= 4 && /[A-Za-z]/.test(name)
}

function looksLikeRunOn(token: string): boolean {
  const text = token.trim()
  if (!text || isProse(text) || splitCombined(text) || isValue(text) || isShortLabel(text)) return false
  const hits = KNOWN_STAT_LABELS.filter((label) => text.includes(label))
  if (hits.length >= 2 && /\d/.test(text)) return true
  return /[A-Za-z]\d|\d[A-Za-z]/.test(text) && hits.length >= 1
}

function tokenText(token: string | number): string {
  return typeof token === 'number' ? String(token) : token.trim()
}

function sourceLines(section: RestoredSection): string[] {
  if (section.lineTokens.length > 0) {
    return section.lineTokens.map((token) => tokenText(token)).filter(Boolean)
  }
  return section.lines.map((line) => line.trim()).filter(Boolean)
}

export function statsSectionKey(section: RestoredSection): string {
  const tokens = sourceLines(section)
  return tokens.join('\u0001')
}

export function presentStatsSection(section: RestoredSection): StatsPresentation {
  const tokens = sourceLines(section)
  const original = section.lines.map((line) => line.trim()).filter(Boolean)
  if (tokens.some((token) => looksLikeRunOn(token)) || (section.lineTokens.length === 0 && original.some((line) => looksLikeRunOn(line)))) {
    return {
      chips: [],
      storedLines: original.length > 0 ? original : tokens,
      unsplittable: true,
      sourceLines: original.length > 0 ? original : tokens,
    }
  }

  const chips: StatsChip[] = []
  const storedLines: string[] = []
  let index = 0
  while (index < tokens.length) {
    const token = tokens[index] ?? ''
    const next = tokens[index + 1] ?? ''
    const after = tokens[index + 2] ?? ''
    const last = tokens[index + 3] ?? ''

    if (isValue(token) && isShortLabel(next)) {
      chips.push({
        label: formatStatLabel(next),
        value: formatStatValue(token),
        stored: `${token} ${next}`,
      })
      index += 2
      continue
    }
    if (isShortLabel(token) && isValue(next) && isArrow(after) && isValue(last)) {
      chips.push({
        label: formatStatLabel(token),
        value: formatStatValue(`${next} ${after} ${last}`),
        stored: `${token} ${next} ${after} ${last}`,
      })
      index += 4
      continue
    }
    if (isShortLabel(token) && isValue(next)) {
      chips.push({
        label: formatStatLabel(token),
        value: formatStatValue(next),
        stored: `${token} ${next}`,
      })
      index += 2
      continue
    }
    const combined = splitCombined(token)
    if (combined) {
      chips.push(combined)
      index += 1
      continue
    }
    if (isShortLabel(token)) {
      chips.push({ label: formatStatLabel(token), value: '', stored: token })
      index += 1
      continue
    }
    storedLines.push(formatUserFacingCopy(token))
    index += 1
  }

  return {
    chips,
    storedLines,
    unsplittable: false,
    sourceLines: tokens,
  }
}

export function isStatsSection(section: RestoredSection): boolean {
  return section.title.trim() === 'Stats'
}

export function isRefinementStatsSection(section: RestoredSection): boolean {
  return isStatsSection(section) && String(section.lineTokens[0] ?? '').trim() === 'Refinement'
}
