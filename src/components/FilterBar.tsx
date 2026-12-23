import { categoryLabel, metricGroupLabel } from '../data/format.ts'
import type {
  CharacterFilter,
  DlcFilter,
  ItemQuery,
  MetricDefinition,
  QuestFilter,
} from '../data/types.ts'
import { AdvancedSearchInput } from '../search/AdvancedSearchInput.tsx'
import { PortalSelect } from './PortalSelect.tsx'

interface FilterBarProps {
  query: ItemQuery
  categories: string[]
  subcategories: string[]
  rarities: string[]
  metrics: MetricDefinition[]
  onChange: (patch: Partial<ItemQuery>) => void
}

export function FilterBar({
  query,
  categories,
  subcategories,
  rarities,
  metrics,
  onChange,
}: FilterBarProps) {
  const metricOptions = [
    { value: '', label: 'No metric' },
    ...metrics.map((metric) => ({
      value: metric.key,
      label: metric.label,
      group: metricGroupLabel(metric.group),
    })),
  ]

  return (
    <section className="toolbar">
      <AdvancedSearchInput
        value={query.search}
        onChange={(search) => onChange({ search })}
        placeholder='Search items... "exact phrase"  iron ore  axe | sword  bek*'
      />
      <div className="filter-grid">
        <label className="field">
          <span>Category</span>
          <select
            value={query.category}
            onChange={(event) =>
              onChange({ category: event.target.value, subcategory: 'all' })
            }
          >
            <option value="all">All categories</option>
            {categories.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Subcategory</span>
          <select
            value={query.subcategory}
            onChange={(event) => onChange({ subcategory: event.target.value })}
          >
            <option value="all">All subcategories</option>
            {subcategories.map((subcategory) => (
              <option key={subcategory} value={subcategory}>
                {subcategory}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Rarity</span>
          <select
            value={query.rarity}
            onChange={(event) => onChange({ rarity: event.target.value })}
          >
            <option value="all">All rarities</option>
            {rarities.map((rarity) => (
              <option key={rarity} value={rarity}>
                {rarity}
              </option>
            ))}
            <option value="unrated">Unrated</option>
          </select>
        </label>
        <label className="field">
          <span>Usable character</span>
          <select
            value={query.character}
            onChange={(event) =>
              onChange({ character: event.target.value as CharacterFilter })
            }
          >
            <option value="all">All characters</option>
            <option value="Kliff">Kliff</option>
            <option value="Damiane">Damiane</option>
            <option value="Oongka">Oongka</option>
            <option value="unrestricted">Unrestricted</option>
          </select>
        </label>
        <label className="field">
          <span>DLC</span>
          <select
            value={query.dlc}
            onChange={(event) => onChange({ dlc: event.target.value as DlcFilter })}
          >
            <option value="all">All items</option>
            <option value="dlc">DLC only</option>
            <option value="base">Base game</option>
          </select>
        </label>
        <label className="field">
          <span>Quest reward</span>
          <select
            value={query.quest}
            onChange={(event) => onChange({ quest: event.target.value as QuestFilter })}
          >
            <option value="all">All items</option>
            <option value="quest">Quest rewards</option>
            <option value="other">Not quest rewards</option>
          </select>
        </label>
      </div>
      <div className="sort-row">
        <div className="field">
          <span>Metric</span>
          <PortalSelect
            ariaLabel="Sort metric"
            searchable
            placeholder="Choose a metric"
            value={query.metricKey}
            options={metricOptions}
            onChange={(metricKey) =>
              onChange({
                metricKey,
                sortKey: metricKey || 'name',
                sortDirection: metricKey ? 'desc' : 'asc',
              })
            }
          />
        </div>
        <label className="field">
          <span>Value</span>
          <select
            value={query.valueSource}
            onChange={(event) =>
              onChange({ valueSource: event.target.value as ItemQuery['valueSource'] })
            }
          >
            <option value="base">Base</option>
            <option value="max">Max refined</option>
          </select>
        </label>
        <label className="field">
          <span>Sort</span>
          <select
            value={query.sortKey === 'name' ? 'name' : 'metric'}
            onChange={(event) =>
              onChange({
                sortKey: event.target.value === 'name' ? 'name' : query.metricKey || 'name',
              })
            }
          >
            <option value="name">Name</option>
            <option value="metric" disabled={!query.metricKey}>
              Selected metric
            </option>
          </select>
        </label>
        <label className="field">
          <span>Direction</span>
          <select
            value={query.sortDirection}
            onChange={(event) =>
              onChange({
                sortDirection: event.target.value as ItemQuery['sortDirection'],
              })
            }
            disabled={query.bestInSlot}
          >
            <option value="desc">Highest first</option>
            <option value="asc">Lowest first</option>
          </select>
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={query.bestInSlot}
            onChange={(event) =>
              onChange({
                bestInSlot: event.target.checked,
                metricKey: event.target.checked && !query.metricKey ? 'attack' : query.metricKey,
                sortKey:
                  event.target.checked
                    ? query.metricKey || 'attack'
                    : query.sortKey,
                sortDirection: event.target.checked ? 'desc' : query.sortDirection,
              })
            }
          />
          Best in slot
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={query.bestInSlot && query.groupBySlot}
            disabled={!query.bestInSlot}
            onChange={(event) => onChange({ groupBySlot: event.target.checked })}
          />
          Group by slot
        </label>
      </div>
    </section>
  )
}
