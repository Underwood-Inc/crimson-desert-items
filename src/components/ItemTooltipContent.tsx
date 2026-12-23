import {
  acquisitionLines,
  categoryLabel,
  formatMetricRange,
  formatMetricValue,
  iconUrl,
  rarityClass,
} from '../data/format.ts'
import type { ItemRecord, MetricDefinition } from '../data/types.ts'

interface ItemTooltipContentProps {
  item: ItemRecord
  metricsByKey: Map<string, MetricDefinition>
}

export function ItemTooltipContent({ item, metricsByKey }: ItemTooltipContentProps) {
  const src = iconUrl(item.icon)
  const metricEntries = Object.entries(item.metrics)

  return (
    <article>
      <header className="tooltip-header">
        {src ? (
          <img className="tooltip-icon" src={src} alt="" />
        ) : (
          <span className="icon-fallback tooltip-icon">No icon</span>
        )}
        <div>
          <h2 className={rarityClass(item.rarity)}>{item.name}</h2>
          <div className="tooltip-meta">
            {[item.rarity, item.tier, item.subcategory ?? categoryLabel(item.category)]
              .filter(Boolean)
              .join(' · ')}
          </div>
          <div className="tooltip-meta">
            {item.usableBy.length > 0
              ? `Usable by ${item.usableBy.join(', ')}`
              : 'No character restriction'}
            {item.flags.isDlc ? ' · DLC' : ''}
            {item.flags.isQuestReward ? ' · Quest reward' : ''}
          </div>
        </div>
      </header>

      {metricEntries.length > 0 ? (
        <section className="tooltip-section">
          <h3>Metrics</h3>
          <table className="metric-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>Base</th>
                <th>Max</th>
              </tr>
            </thead>
            <tbody>
              {metricEntries.map(([key, value]) => {
                const definition = metricsByKey.get(key)
                return (
                  <tr key={key}>
                    <td>{definition?.label ?? key}</td>
                    <td>{formatMetricValue(value.base, definition?.unit ?? 'flat')}</td>
                    <td>{formatMetricValue(value.max, definition?.unit ?? 'flat')}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      ) : null}

      {item.effects.length > 0 ? (
        <section className="tooltip-section">
          <h3>Effects</h3>
          <ul>
            {item.effects.map((effect) => (
              <li key={`${effect.category}-${effect.name}`}>{effect.name}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {item.abyssGear ? (
        <section className="tooltip-section">
          <h3>Abyss Gear</h3>
          <p>{item.abyssGear.sockets} sockets</p>
          {item.abyssGear.preSlotted.length > 0 ? (
            <ul>
              {item.abyssGear.preSlotted.map((slot) => (
                <li key={slot.name}>
                  {slot.name}
                  {slot.effect ? ` — ${slot.effect}` : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {item.refinement.length > 0 ? (
        <section className="tooltip-section">
          <h3>Refinement</h3>
          <table className="refine-table">
            <thead>
              <tr>
                <th>Level</th>
                <th>Materials</th>
                <th>Price</th>
              </tr>
            </thead>
            <tbody>
              {item.refinement.map((level) => (
                <tr key={level.level}>
                  <td>+{level.level}</td>
                  <td>
                    {level.materials.length > 0
                      ? level.materials
                          .map((material) => `${material.quantity}x ${material.name}`)
                          .join(', ')
                      : '—'}
                  </td>
                  <td>
                    {level.price === null
                      ? '—'
                      : formatMetricRange(
                          { base: level.price, max: level.price },
                          metricsByKey.get('price'),
                        )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {item.acquisition.length > 0 ? (
        <section className="tooltip-section">
          <h3>Acquisition</h3>
          <ul>
            {item.acquisition.flatMap((entry, index) =>
              acquisitionLines(entry).map((line) => (
                <li key={`${entry.type}-${index}-${line}`}>{line}</li>
              )),
            )}
          </ul>
        </section>
      ) : null}
    </article>
  )
}
