import { useState, type ReactNode } from 'react'
import type {
  AlternativeCostLine,
  CraftProfitRow,
  MaterialCostLine,
} from '../../molecules/catalog/craftingCost.ts'
import type { ScrapedPriceQuote, VendorPriceQuote } from '../../atoms/craftingCatalog.ts'
import { formatUnstatedPrice } from '../../molecules/catalog/currency.ts'
import { InfoTip } from './InfoTip.tsx'
import { Price, PriceCopy } from './Price.tsx'

export interface CraftingHelperProps {
  summaryText: string
  filter: 'all' | 'complete' | 'incomplete'
  sortDirection: 'asc' | 'desc'
  rows: CraftProfitRow[]
  selectedId: string | null
  onFilter: (filter: 'all' | 'complete' | 'incomplete') => void
  onSortProfit: () => void
  onSelect: (itemId: string) => void
  itemImageUrl: (icon: string | null) => string | null
  materialImageUrl: (name: string) => string | null
  assetBaseUrl: string
}

function CraftIcon({ src, lazy = false }: { src: string | null; lazy?: boolean }) {
  const [failed, setFailed] = useState(false)
  if (!src || failed) {
    return <span className="icon-fallback craft-icon" aria-hidden="true" />
  }
  return (
    <img
      className="craft-icon"
      src={src}
      alt=""
      loading={lazy ? 'lazy' : 'eager'}
      onError={() => setFailed(true)}
    />
  )
}

function StoredVendorPairs({ quotes }: { quotes: VendorPriceQuote[] }) {
  if (quotes.length === 0) return <span className="craft-fact">Stored vendor price unknown</span>
  return (
    <ul className="craft-vendor-pairs">
      {quotes.map((quote, index) => (
        <li key={`${quote.label}-${quote.text}-${index}`}>
          <span>{quote.label}</span>
          <span className="figure">{formatUnstatedPrice(quote.text)}</span>
        </li>
      ))}
    </ul>
  )
}

function CopperVendorPairs({ quotes, assetBaseUrl }: { quotes: ScrapedPriceQuote[]; assetBaseUrl: string }) {
  if (quotes.length === 0) {
    return (
      <span className="craft-fact">
        <PriceCopy text="Copper vendor price unknown" assetBaseUrl={assetBaseUrl} />
      </span>
    )
  }
  return (
    <ul className="craft-vendor-pairs">
      {quotes.map((quote, index) => (
        <li key={`${quote.label}-${quote.text}-${quote.currency}-${index}`}>
          <span>{quote.label}</span>
          <Price assetBaseUrl={assetBaseUrl} copper={quote.currency === 'silver' ? quote.value * 100 : quote.value} />
        </li>
      ))}
    </ul>
  )
}

function materialFacts(line: MaterialCostLine, assetBaseUrl: string): ReactNode[] {
  const facts: ReactNode[] = []
  const copperValues = [...new Set(line.copperVendorQuotes.map((quote) => quote.value))]
  if (copperValues.length === 0) {
    facts.push(<PriceCopy key="copper-unknown" text="Copper vendor price unknown" assetBaseUrl={assetBaseUrl} />)
  } else if (copperValues.length === 1) {
    facts.push(
      <span className="craft-fact-price">
        <PriceCopy text="Copper vendor price" assetBaseUrl={assetBaseUrl} />{' '}
        <Price assetBaseUrl={assetBaseUrl} copper={line.copperVendorUnit} />
      </span>,
    )
  } else {
    facts.push(
      <span className="craft-fact-price">
        <PriceCopy text="Lowest copper vendor price" assetBaseUrl={assetBaseUrl} />{' '}
        <Price assetBaseUrl={assetBaseUrl} copper={line.copperVendorUnit} />
      </span>,
    )
  }
  const storedValues = [...new Set(line.vendorQuotes.map((quote) => quote.value))]
  if (storedValues.length === 1) {
    facts.push(
      <PriceCopy
        key="stored-one"
        text={`Stored vendor price ${formatUnstatedPrice(String(storedValues[0]))}, not used as copper cost`}
        assetBaseUrl={assetBaseUrl}
      />,
    )
  } else if (storedValues.length > 1) {
    facts.push(
      <PriceCopy
        key="stored-many"
        text={`Stored vendor prices ${storedValues.join(', ')} (currency not stated), not used as copper cost`}
        assetBaseUrl={assetBaseUrl}
      />,
    )
  }
  if (line.buyUnit != null && line.copperVendorUnit != null && line.buyUnit === line.copperVendorUnit) {
    facts.push(
      <span className="craft-fact-price">
        Buy price <Price assetBaseUrl={assetBaseUrl} copper={line.buyUnit} />, not used as cost
      </span>,
    )
  } else if (line.buyUnit != null) {
    facts.push(`Buy price ${formatUnstatedPrice(line.buyPriceText ?? String(line.buyUnit))}, not used as cost`)
  }
  if (line.craftable) {
    facts.push(
      line.craftUnit == null ? (
        'Craft cost unknown'
      ) : (
        <span className="craft-fact-price">
          Craft cost <Price assetBaseUrl={assetBaseUrl} copper={line.craftUnit} />
        </span>
      ),
    )
  }
  if (line.lineCost != null) {
    facts.push(
      line.basis === 'craft' ? (
        'Cost used: craft cost'
      ) : (
        <PriceCopy key="cost-used" text="Cost used: copper vendor price" assetBaseUrl={assetBaseUrl} />
      ),
    )
  }
  if (line.copperVendorUnit == null && line.sellCopper != null) {
    facts.push(
      <span className="craft-fact-price">
        Sell price <Price assetBaseUrl={assetBaseUrl} copper={line.sellCopper} />, not used as cost
      </span>,
    )
  } else if (line.copperVendorUnit == null && line.sellUnit != null) {
    facts.push(`Sell price ${formatUnstatedPrice(line.sellPriceText ?? String(line.sellUnit))}, not used as cost`)
  }
  if (line.copperVendorUnit == null && line.silverBase != null) {
    facts.push(
      <span className="craft-fact-price">
        <PriceCopy text="Silver Price base" assetBaseUrl={assetBaseUrl} />{' '}
        <Price assetBaseUrl={assetBaseUrl} silver={line.silverBase} />
        {line.silverMax != null && line.silverMax !== line.silverBase ? (
          <>
            {' '}
            · Max <Price assetBaseUrl={assetBaseUrl} silver={line.silverMax} />
          </>
        ) : null}
        , not used as cost
      </span>,
    )
  }
  if (
    line.note &&
    line.basis === 'unknown' &&
    line.note !== 'Vendor price unknown' &&
    line.note !== 'Buy price unknown' &&
    line.note !== 'Price unknown'
  ) {
    facts.push(<PriceCopy key="note" text={line.note} assetBaseUrl={assetBaseUrl} />)
  }
  return facts
}

function MaterialRow({
  line,
  materialImageUrl,
  depth,
  assetBaseUrl,
}: {
  line: MaterialCostLine
  materialImageUrl: (name: string) => string | null
  depth: number
  assetBaseUrl: string
}) {
  return (
    <div className="craft-material" style={{ marginLeft: depth * 14 }}>
      <div className="craft-material-main">
        <CraftIcon src={materialImageUrl(line.name)} />
        <span className="craft-qty">{line.quantityText}</span>
        <span className="craft-name">{line.name}</span>
        <span className="craft-line-cost">
          {line.lineCost == null ? (
            <span className="craft-fact-label">Material line cost: unknown</span>
          ) : (
            <>
              <span className="craft-fact-label">Material line cost (copper)</span>
              <Price assetBaseUrl={assetBaseUrl} copper={line.lineCost} />
            </>
          )}
        </span>
      </div>
      {new Set(line.copperVendorQuotes.map((quote) => quote.value)).size > 1 ? (
        <div className="craft-vendor-block">
          <span className="craft-fact-label">
            <PriceCopy text="Copper vendor prices" assetBaseUrl={assetBaseUrl} />
          </span>
          <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={line.copperVendorQuotes} />
        </div>
      ) : null}
      {line.vendorQuotes.length > 0 ? (
        <div className="craft-vendor-block">
          <span className="craft-fact-label">Stored vendor prices, currency not stated</span>
          <StoredVendorPairs quotes={line.vendorQuotes} />
        </div>
      ) : null}
      <div className="craft-facts">
        {materialFacts(line, assetBaseUrl).map((fact, index) => (
          <span className="craft-fact" key={index}>
            {fact}
          </span>
        ))}
      </div>
      {line.nested && line.craftable ? (
        <details className="craft-nested">
          <summary>Crafting recipe for {line.name}</summary>
          <RecipeCost
            detail={line.nested}
            materialImageUrl={materialImageUrl}
            depth={depth + 1}
            assetBaseUrl={assetBaseUrl}
          />
        </details>
      ) : null}
    </div>
  )
}

function GroupBlock({
  group,
  materialImageUrl,
  depth,
  assetBaseUrl,
}: {
  group: AlternativeCostLine
  materialImageUrl: (name: string) => string | null
  depth: number
  assetBaseUrl: string
}) {
  return (
    <div className="craft-group" style={{ marginLeft: depth * 14 }}>
      <div className="craft-group-head">
        <span>
          Any {group.quantityText} · {group.groupName}
        </span>
        <span>{group.lineCost == null ? 'Price unknown' : <Price assetBaseUrl={assetBaseUrl} copper={group.lineCost} />}</span>
      </div>
      <p className="craft-note">{group.note}</p>
      {group.options.map((option) => (
        <MaterialRow
          key={`${group.groupName}-${option.name}`}
          line={option}
          materialImageUrl={materialImageUrl}
          depth={depth + 1}
          assetBaseUrl={assetBaseUrl}
        />
      ))}
    </div>
  )
}

function RecipeCost({
  detail,
  materialImageUrl,
  depth,
  assetBaseUrl,
}: {
  detail: NonNullable<CraftProfitRow['detail']>
  materialImageUrl: (name: string) => string | null
  depth: number
  assetBaseUrl: string
}) {
  return (
    <div className="craft-recipe">
      {detail.materials.map((line) => (
        <MaterialRow
          key={`${line.name}-${line.quantityText}`}
          line={line}
          materialImageUrl={materialImageUrl}
          depth={depth}
          assetBaseUrl={assetBaseUrl}
        />
      ))}
      {detail.groups.map((group) => (
        <GroupBlock
          key={`${group.groupName}-${group.quantityText}`}
          group={group}
          materialImageUrl={materialImageUrl}
          depth={depth}
          assetBaseUrl={assetBaseUrl}
        />
      ))}
      {detail.note === 'Recipe loop' ? <p className="craft-note">Recipe loop</p> : null}
    </div>
  )
}

function sellDisplay(row: CraftProfitRow, assetBaseUrl: string): ReactNode {
  if (row.cannotSell) return 'Cannot sell'
  if (row.sellCopper != null) return <Price assetBaseUrl={assetBaseUrl} copper={row.sellCopper} />
  if (row.sellValue != null) {
    return <bdi className="figure">{formatUnstatedPrice(row.sellPriceText ?? String(row.sellValue))}</bdi>
  }
  return 'Unknown'
}

export function CraftingHelper({
  summaryText,
  filter,
  sortDirection,
  rows,
  selectedId,
  onFilter,
  onSortProfit,
  onSelect,
  itemImageUrl,
  materialImageUrl,
  assetBaseUrl,
}: CraftingHelperProps) {
  const selected = rows.find((row) => row.itemId === selectedId) ?? rows[0] ?? null

  return (
    <section className="craft-helper">
      <div className="craft-helper-head">
        <div className="craft-helper-title">
          <h2>Crafting helper</h2>
          <p className="craft-summary">
            <PriceCopy text={summaryText} assetBaseUrl={assetBaseUrl} />
          </p>
        </div>
        <div className="craft-controls">
          <button type="button" className={filter === 'all' ? 'is-active' : undefined} onClick={() => onFilter('all')}>
            All craftable
          </button>
          <button
            type="button"
            className={filter === 'complete' ? 'is-active' : undefined}
            onClick={() => onFilter('complete')}
          >
            Complete profit
          </button>
          <button
            type="button"
            className={filter === 'incomplete' ? 'is-active' : undefined}
            onClick={() => onFilter('incomplete')}
          >
            Incomplete
          </button>
          <button type="button" onClick={onSortProfit}>
            Profit {sortDirection === 'desc' ? 'high to low' : 'low to high'}
          </button>
        </div>
        <details className="craft-price-rules">
          <summary>Price rules</summary>
          <dl>
            <div>
              <dt>Material cost</dt>
              <dd>
                <PriceCopy text="Lowest vendor price published in copper or silver" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Craftable material</dt>
              <dd>
                <PriceCopy text="Lower of copper vendor price and craft cost" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Sale value</dt>
              <dd>
                <PriceCopy
                  text="The sell price used for profit, shown once in copper or silver when the currency is known"
                  assetBaseUrl={assetBaseUrl}
                />
              </dd>
            </div>
            <div>
              <dt>Buy and vendor prices</dt>
              <dd>
                <PriceCopy
                  text="Shown with currency when that amount is already known as copper or silver; otherwise shown as published without conversion"
                  assetBaseUrl={assetBaseUrl}
                />
              </dd>
            </div>
            <div>
              <dt>Vendor price</dt>
              <dd>Purchase price, not used as sale value</dd>
            </div>
            <div>
              <dt>
                <PriceCopy text="Silver Price" assetBaseUrl={assetBaseUrl} />
              </dt>
              <dd>Shown, not used as cost or sale value</dd>
            </div>
            <div>
              <dt>Conversion</dt>
              <dd>
                <PriceCopy text="100 copper = 1 silver, used only when the published currency is stated" assetBaseUrl={assetBaseUrl} />
              </dd>
            </div>
            <div>
              <dt>Missing price</dt>
              <dd>Unknown, not treated as zero</dd>
            </div>
          </dl>
        </details>
      </div>
      <div className="craft-layout">
        <div className="craft-list" role="list">
          <div className="craft-list-head">
            <span>Item</span>
            <span>Sell price</span>
            <span>Material cost</span>
            <button type="button" onClick={onSortProfit}>
              Profit
            </button>
          </div>
          {rows.map((row) => (
            <button
              type="button"
              role="listitem"
              key={row.itemId}
              className={row.itemId === selected?.itemId ? 'craft-row is-selected' : 'craft-row'}
              onClick={() => onSelect(row.itemId)}
            >
              <span className="craft-row-item">
                <CraftIcon src={itemImageUrl(row.icon)} lazy />
                <span>{row.name}</span>
              </span>
              <span className="craft-price-cell">{sellDisplay(row, assetBaseUrl)}</span>
              <span className="craft-price-cell">
                {row.craftCostCopper == null ? 'Unknown' : <Price assetBaseUrl={assetBaseUrl} copper={row.craftCostCopper} />}
              </span>
              <span
                className={
                  row.complete && row.profitCopper != null ? 'craft-profit craft-price-cell' : 'craft-incomplete craft-price-cell'
                }
              >
                {row.complete && row.profitCopper != null ? <Price assetBaseUrl={assetBaseUrl} copper={row.profitCopper} /> : 'Incomplete'}
              </span>
            </button>
          ))}
        </div>
        <div className="craft-detail">
          {selected ? (
            <>
              <div className="craft-detail-head">
                <CraftIcon src={itemImageUrl(selected.icon)} />
                <div>
                  <h3>{selected.name}</h3>
                  {selected.recipes.map((recipe, index) => (
                    <p className="craft-station" key={`${recipe.itemId}-station-${index}`}>
                      {recipe.station ? `Crafted at ${recipe.station}` : recipe.title}
                      {recipe.storedCopies > 1 ? ` · stored ${recipe.storedCopies} times` : ''}
                    </p>
                  ))}
                </div>
              </div>
              <div className="craft-score">
                <div>
                  <span>Sale value used</span>
                  <strong>
                    {selected.cannotSell
                      ? 'Cannot sell'
                      : selected.sellCopper != null
                        ? <Price assetBaseUrl={assetBaseUrl} copper={selected.sellCopper} />
                        : selected.sellValue != null
                          ? (
                              <bdi className="figure">
                                {formatUnstatedPrice(selected.sellPriceText ?? String(selected.sellValue))}
                              </bdi>
                            )
                          : 'Sell price unknown'}
                  </strong>
                </div>
                <div>
                  <span>Material cost</span>
                  <strong>
                    {selected.craftCostCopper == null ? 'Price unknown' : <Price assetBaseUrl={assetBaseUrl} copper={selected.craftCostCopper} />}
                  </strong>
                </div>
                <InfoTip tip="Sell price minus material cost" className="craft-score-box">
                  <span className="craft-score-label">
                    Profit
                    <bdi className="info-mark" aria-hidden="true">
                      i
                    </bdi>
                  </span>
                  <strong>
                    {selected.complete && selected.profitCopper != null ? (
                      <Price assetBaseUrl={assetBaseUrl} copper={selected.profitCopper} />
                    ) : (
                      selected.status
                    )}
                  </strong>
                </InfoTip>
              </div>
              <div className="craft-prices">
                <div className="craft-price-block">
                  <div className="craft-price-label">
                    <PriceCopy text="Copper vendor price, not used as sale value" assetBaseUrl={assetBaseUrl} />
                  </div>
                  <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={selected.copperVendorQuotes} />
                </div>
                <div className="craft-price-block">
                  <div className="craft-price-label">Stored vendor price, currency not stated</div>
                  <StoredVendorPairs quotes={selected.vendorQuotes} />
                </div>
                <div className="craft-price-block">
                  <div className="craft-price-label">
                    <PriceCopy text="Silver Price, not used" assetBaseUrl={assetBaseUrl} />
                  </div>
                  <div>
                    {selected.silverBase == null ? (
                      <PriceCopy text="Silver Price unknown" assetBaseUrl={assetBaseUrl} />
                    ) : (
                      <span className="craft-fact-price">
                        Base <Price assetBaseUrl={assetBaseUrl} silver={selected.silverBase} />
                        {' · '}
                        Max <Price assetBaseUrl={assetBaseUrl} silver={selected.silverMax ?? selected.silverBase} />
                      </span>
                    )}
                  </div>
                </div>
              </div>
              {selected.recipes.map((recipe, index) => (
                <div className="craft-recipe-block" key={`${recipe.itemId}-${index}`}>
                  {selected.recipes.length > 1 ? (
                    <p className="craft-station">
                      {recipe.station ? `Crafted at ${recipe.station}` : recipe.title}
                      {recipe.storedCopies > 1 ? ` · stored ${recipe.storedCopies} times` : ''}
                    </p>
                  ) : null}
                  {selected.recipeDetails[index] ? (
                    <RecipeCost
                      detail={selected.recipeDetails[index]!}
                      materialImageUrl={materialImageUrl}
                      depth={0}
                      assetBaseUrl={assetBaseUrl}
                    />
                  ) : null}
                </div>
              ))}
            </>
          ) : (
            <p>No craftable items match this filter.</p>
          )}
        </div>
      </div>
    </section>
  )
}
