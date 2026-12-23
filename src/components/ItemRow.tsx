import { formatMetricValue, iconUrl, rarityClass } from '../data/format.ts'
import type { ListItem, MetricDefinition, MetricValueSource } from '../data/types.ts'
import { useItemTooltip } from '../tooltip/ItemTooltipHost.tsx'

interface ItemRowProps {
  item: ListItem
  rank: number | null
  metric: MetricDefinition | undefined
  valueSource: MetricValueSource
}

export function ItemRow({ item, rank, metric, valueSource }: ItemRowProps) {
  const tooltip = useItemTooltip()
  const src = iconUrl(item.icon)
  const metricValue = valueSource === 'base' ? item.metricBase : item.metricMax
  const active = tooltip.activeId === item.id

  return (
    <button
      type="button"
      className={active ? 'item-row is-active' : 'item-row'}
      onMouseEnter={(event) => tooltip.showFromPointer(item.id, event.currentTarget)}
      onMouseLeave={() => tooltip.hideFromPointer()}
      onFocus={(event) => tooltip.showFromFocus(item.id, event.currentTarget)}
      onBlur={() => tooltip.hideFromFocus()}
      onClick={(event) => tooltip.togglePinned(item.id, event.currentTarget)}
    >
      {src ? (
        <img className="item-icon" src={src} alt="" loading="lazy" />
      ) : (
        <span className="icon-fallback">—</span>
      )}
      <span className={`item-name ${rarityClass(item.rarity)}`}>
        {rank !== null ? `${rank}. ` : ''}
        {item.name}
      </span>
      <span className="muted col-optional">{item.categoryLabel}</span>
      <span className="muted">{item.slotLabel}</span>
      <span className={`muted col-optional ${rarityClass(item.rarity)}`}>
        {item.rarity ?? '—'}
      </span>
      <span className="muted col-optional">
        {item.usableBy.length > 0 ? item.usableBy.join(', ') : 'Any'}
      </span>
      <span className="muted">
        {metric && metricValue != null ? formatMetricValue(metricValue, metric.unit) : '—'}
      </span>
      <span className="muted col-optional">
        {[item.isDlc ? 'DLC' : null, item.isQuestReward ? 'Quest' : null]
          .filter(Boolean)
          .join(' · ') || '—'}
      </span>
    </button>
  )
}
