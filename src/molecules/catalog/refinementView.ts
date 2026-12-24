import { priceDisplayFromCopper } from './currency.ts'
import { formatMetricValue } from './metricFormat.ts'
import {
  LEVEL_TOKEN,
  QUANTITY_TOKEN,
  resolveIcon,
  compact,
  uniquePush,
  levelNumber,
  levelLabel,
  isRefinementSection,
  draftFor,
  addStat,
  addChip,
  addAlternative,
  parseNumeric,
  splitMaterials,
  tokensForLevel,
  chipsFromTokens,
  parseStatText,
  statsFromTokens,
  statsFromLooseTokens,
  addParsedStats,
  presentLevel,
  materialSignature,
  chipSignature,
  rememberMaterialSet,
  humanizeRefinementStatLine,
} from './refinementHelpers.ts'

function refinementCellText(cell: string | number | undefined): string {
  if (cell == null) return ''
  const raw = typeof cell === 'number' ? String(cell) : cell.trim()
  if (!raw || LEVEL_TOKEN.test(raw) || QUANTITY_TOKEN.test(raw)) return raw
  if (/level_ship/i.test(raw) || /^.+Level_Ship\d+$/i.test(raw)) {
    return humanizeRefinementStatLine(raw)
  }
  return raw
}
import type { LevelDraft, RefinementCurve, RefinementLevelView, RefinementViewModel } from './refinementTypes.ts'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { MetricDefinition } from '../../atoms/metricDefinition.ts'

export type {
  RefinementAlternativeView,
  RefinementChip,
  RefinementCurve,
  RefinementLevelView,
  RefinementNote,
  RefinementStatView,
  RefinementViewModel,
} from './refinementTypes.ts'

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
    if (entry.price != null) uniquePush(draft.prices, String(Math.round(entry.price)))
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
    const lineTokens = section.lineTokens.map((token) => refinementCellText(token))
    if (section.title.trim() === 'Stats' && lineTokens[0] === 'Refinement') {
      const level = levelNumber(lineTokens[1] ?? '')
      const text = section.lines.join(' ').trim() || lineTokens.join(' ')
      if (level == null) uniquePush(leftover, text)
      else {
        const draft = draftFor(levels, level)
        uniquePush(draft.extra, text)
        addParsedStats(draft, statsFromLooseTokens(lineTokens, statLabels))
      }
      continue
    }
    if (!isRefinementSection(section)) continue

    const usedTokens = new Set<string>()
    const levelLabels = new Set(
      section.tables.flatMap((table) =>
        table.rows
          .map((row) => refinementCellText(row.cells[0]))
          .filter((label) => levelNumber(label) != null),
      ),
    )
    for (const table of section.tables) {
      let previousMaterials = ''
      for (const row of table.rows) {
        const mobile = (row.rowClass ?? '').includes('mat-row-mobile')
        if (mobile) {
          const cell = row.cells.join('')
          if (previousMaterials && compact(cell) === compact(previousMaterials)) continue
          if (refinementCellText(cell as string | number)) uniquePush(leftover, refinementCellText(cell as string | number))
          continue
        }
        const level = levelNumber(refinementCellText(row.cells[0]))
        if (level == null) {
          uniquePush(leftover, row.cells.map((c) => refinementCellText(c)).filter(Boolean).join(' '))
          continue
        }
        const draft = draftFor(levels, level)
        uniquePush(draft.labels, refinementCellText(row.cells[0]))
        table.headers.forEach((header, index) => {
          const cell = row.cells[index] ?? ''
          const name = header.trim()
          if (!name || name === 'Level') return
          if (/^price$/i.test(name)) {
            draft.priceLabel = 'Silver Price'
            uniquePush(draft.prices, refinementCellText(cell as string | number))
            return
          }
          if (/material/i.test(name)) {
            const materialText = refinementCellText(cell as string | number)
            previousMaterials = materialText
            uniquePush(draft.rawMaterials, materialText)
            const tokenBits = tokensForLevel(lineTokens, level, draft.labels, levelLabels)
            const fromTokens = chipsFromTokens(tokenBits)
            const fromCell = splitMaterials(materialText)
            const parsed = fromCell.length >= fromTokens.materials.length ? fromCell : fromTokens.materials
            const tokenChips = fromTokens.materials.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) }))
            const cellChips = fromCell.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) }))
            rememberMaterialSet(draft, cellChips.length > 0 ? cellChips : tokenChips, materialText)
            for (const chip of tokenChips) addChip(draft, chip)
            for (const chip of cellChips) addChip(draft, chip)
            for (const alternative of fromTokens.alternatives) {
              addAlternative(draft, {
                ...alternative,
                chips: alternative.chips.map((chip) => ({ ...chip, icon: resolveIcon(chip.name, iconForName) })),
              })
            }
            const cellText = refinementCellText(cell as string | number)
            if (cellText && cellText !== '—' && parsed.length === 0) uniquePush(draft.materialText, cellText)
            else if (
              cellText &&
              compact(cellText) !== compact(parsed.map((chip) => `${chip.quantity}${chip.name}`).join('')) &&
              compact(cellText) !== compact(parsed.map((chip) => `${chip.name}${chip.quantity}`).join(''))
            ) {
              uniquePush(draft.materialText, cellText)
            }
            return
          }
          if (/^stats\b/i.test(name) || /stats and perks/i.test(name)) {
            uniquePush(draft.statText, refinementCellText(cell as string | number))
            const tokenStats = statsFromTokens(tokensForLevel(lineTokens, level, draft.labels, levelLabels), statLabels)
            addParsedStats(draft, tokenStats)
            if (tokenStats.length === 0) {
              addParsedStats(draft, parseStatText(refinementCellText(cell as string | number), statLabels))
            }
            return
          }
          addStat(draft, name, refinementCellText(cell as string | number), parseNumeric(cell as string | number))
        })
      }
    }

    for (const level of levels.keys()) {
      const draft = levels.get(level)
      if (!draft) continue
      const tokenBits = tokensForLevel(lineTokens, level, draft.labels, levelLabels)
      addParsedStats(draft, statsFromTokens(tokenBits, statLabels))
    }
    for (const token of lineTokens) usedTokens.add(token)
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
      const priceTokens = new Set(
        [...levels.values()].flatMap((draft) => draft.prices).map((value) => refinementCellText(value)),
      )
      for (const token of lineTokens) {
        if (priceTokens.has(token)) continue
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
      priceSilver: draft.prices[0] ? parseNumeric(draft.prices[0]) : null,
      extra: (() => {
        const priceText = draft.prices[0] ? refinementCellText(draft.prices[0]) : null
        return [...draft.prices.slice(1), ...draft.extra, ...draft.labels.filter((label) => label !== levelLabel(draft.level, draft.labels))].filter(
          (entry) => refinementCellText(entry as string | number) !== priceText,
        )
      })(),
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
        single.priceSilver != null
          ? ''
          : single.price
            ? `${single.priceLabel} ${single.price}`
            : '',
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
    const shown = views.flatMap((level) => {
      if (level.priceSilver != null) {
        return [priceDisplayFromCopper(level.priceSilver).amountText]
      }
      return level.price ? [level.price] : []
    })
    curves.push({
      label: views.find((level) => level.priceLabel)?.priceLabel ?? 'Silver Price',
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
