import { useState, type ReactNode } from 'react'
import type {
  AlternativeCostLine,
  CraftProfitRow,
  MaterialCostLine,
} from '../../molecules/catalog/craftingCost.ts'
import type { ScrapedPriceQuote, VendorPriceQuote } from '../../atoms/craftingCatalog.ts'
import { formatUnstatedPrice } from '../../molecules/catalog/currency.ts'
import { dedupeListedQuotes } from '../../molecules/catalog/dedupeListedQuotes.ts'
import {
  materialLineCostLabel,
  materialSellMatchesListed,
} from '../../molecules/catalog/materialQuotePresentation.ts'
import { storedVendorQuotesBesideScraped } from '../../molecules/catalog/filterRedundantVendorQuotes.ts'
import { labeledSellQuotes } from '../../molecules/catalog/sellQuotePresentation.ts'
import { scrapedQuotePlaceLabel } from '../../molecules/catalog/scrapedQuotePresentation.ts'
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
      {quotes.map((quote, index) => {
        const place = scrapedQuotePlaceLabel(quote) ?? quote.label
        const copper = quote.currency === 'silver' ? quote.value * 100 : quote.value
        return (
          <li className="craft-vendor-pair-row" key={`${quote.label}-${quote.text}-${quote.currency}-${index}`}>
            <span className="craft-vendor-name">{place}</span>
            <span className="craft-vendor-amount">
              <Price assetBaseUrl={assetBaseUrl} copper={copper} />
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function ItemPriceReferenceLines({
  selected,
  assetBaseUrl,
}: {
  selected: CraftProfitRow
  assetBaseUrl: string
}) {
  const rows: Array<{ key: string; label: string; node: ReactNode }> = []

  if (selected.copperVendorQuotes.length > 0) {
    rows.push({
      key: 'vendor-copper',
      label: 'Buy from vendor',
      node: <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={selected.copperVendorQuotes} />,
    })
  }

  const storedVendorQuotes = storedVendorQuotesBesideScraped(
    selected.vendorQuotes,
    selected.scrapedQuotes ?? [],
  )
  if (storedVendorQuotes.length > 0) {
    rows.push({
      key: 'vendor-stored',
      label: 'Stored vendor price (unstated)',
      node: <StoredVendorPairs quotes={storedVendorQuotes} />,
    })
  }

  if (selected.silverBase != null) {
    rows.push({
      key: 'silver-metric',
      label: 'Silver Price stat (base → max refinement)',
      node: (
        <>
          <Price assetBaseUrl={assetBaseUrl} silver={selected.silverBase} />
          {' → '}
          <Price assetBaseUrl={assetBaseUrl} silver={selected.silverMax ?? selected.silverBase} />
        </>
      ),
    })
  }

  if (rows.length === 0) return null

  return (
    <dl className="craft-price-kinds craft-price-kinds-item">
      {rows.map((row) => (
        <div className="craft-price-kind-row" key={row.key}>
          <dt>{row.label}</dt>
          <dd>{row.node}</dd>
        </div>
      ))}
    </dl>
  )
}

function MaterialPriceKindLines({ line, assetBaseUrl }: { line: MaterialCostLine; assetBaseUrl: string }) {
  const rows: Array<{ key: string; label: string; node: ReactNode }> = []
  const copperValues = [...new Set(line.copperVendorQuotes.map((quote) => quote.value))]
  if (copperValues.length === 1 && line.copperVendorUnit != null) {
    rows.push({
      key: 'vendor-buy',
      label: 'Buy from vendor (material)',
      node: <Price assetBaseUrl={assetBaseUrl} copper={line.copperVendorUnit} />,
    })
  } else if (copperValues.length > 1) {
    rows.push({
      key: 'vendor-buys',
      label: 'Buy from vendor (material)',
      node: <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={line.copperVendorQuotes} />,
    })
  }

  const listedOnly = dedupeListedQuotes(line.listedQuotes)
  const sellMatchesListed = materialSellMatchesListed(line)

  if (sellMatchesListed) {
    rows.push({
      key: 'listed-sell-same',
      label: 'Listed and sell price',
      node: (
        <div className="craft-price-explain">
          <Price assetBaseUrl={assetBaseUrl} copper={line.sellCopper} />
          <p className="craft-note craft-note-tight">
            The same amount is the listed price and the sell price. It is not a vendor buy price, so craft
            cost stays unknown.
          </p>
        </div>
      ),
    })
  } else {
    if (line.sellCopper != null) {
      rows.push({
        key: 'sell',
        label: 'Sell price (when selling this material)',
        node: <Price assetBaseUrl={assetBaseUrl} copper={line.sellCopper} />,
      })
    } else if (line.sellUnit != null) {
      rows.push({
        key: 'sell-stored',
        label: 'Sell price (stored)',
        node: <>{formatUnstatedPrice(line.sellPriceText ?? String(line.sellUnit))}</>,
      })
    }

    if (listedOnly.length > 0) {
      rows.push({
        key: 'listed',
        label: 'Listed price (no vendor named)',
        node: <CopperVendorPairs assetBaseUrl={assetBaseUrl} quotes={listedOnly} />,
      })
    }
  }

  if (line.silverBase != null) {
    rows.push({
      key: 'silver',
      label: 'Silver Price stat',
      node: (
        <>
          <Price assetBaseUrl={assetBaseUrl} silver={line.silverBase} />
          {line.silverMax != null && line.silverMax !== line.silverBase ? (
            <>
              {' '}
              <span className="craft-fact-label">max</span>{' '}
              <Price assetBaseUrl={assetBaseUrl} silver={line.silverMax} />
            </>
          ) : null}
        </>
      ),
    })
  }

  if (line.craftable && line.craftUnit != null) {
    rows.push({
      key: 'craft',
      label: 'Craft cost',
      node: <Price assetBaseUrl={assetBaseUrl} copper={line.craftUnit} />,
    })
  }

  if (line.vendorQuotes.length > 0 && line.copperVendorUnit == null) {
    rows.push({
      key: 'stored-vendor',
      label: 'Stored vendor price (unstated)',
      node: <StoredVendorPairs quotes={line.vendorQuotes} />,
    })
  }

  if (rows.length === 0) return null

  return (
    <dl className="craft-price-kinds">
      {rows.map((row) => (
        <div className="craft-price-kind-row" key={row.key}>
          <dt>{row.label}</dt>
          <dd>{row.node}</dd>
        </div>
      ))}
    </dl>
  )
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
  const costBasisLabel = materialLineCostLabel(line)

  return (
    <div className="craft-material" style={{ marginLeft: depth * 14 }}>
      <div className="craft-material-main">
        <CraftIcon src={materialImageUrl(line.name)} />
        <span className="craft-qty">{line.quantityText}</span>
        <span className="craft-name">{line.name}</span>
        <span className="craft-line-cost">
          {line.lineCost == null ? (
            <span className="craft-fact-label">{costBasisLabel}</span>
          ) : (
            <>
              <span className="craft-fact-label">{costBasisLabel}</span>
              <Price assetBaseUrl={assetBaseUrl} copper={line.lineCost} />
            </>
          )}
        </span>
      </div>
      <MaterialPriceKindLines line={line} assetBaseUrl={assetBaseUrl} />
      {line.lineCost != null &&
      line.unitCost != null &&
      line.quantity > 1 &&
      (line.basis === 'vendor' || line.basis === 'buy') ? (
        <p className="craft-note craft-note-tight">
          <span className="craft-fact-label">Vendor unit price</span>{' '}
          <Price assetBaseUrl={assetBaseUrl} copper={line.unitCost} />
        </p>
      ) : null}
      {line.lineCost == null &&
      line.copperVendorUnit == null &&
      line.listedQuotes.length > 0 &&
      line.vendorQuotes.length === 0 &&
      !materialSellMatchesListed(line) ? (
        <p className="craft-note craft-note-tight">
          Craft cost stays unknown: only a listed price is known, not a named vendor purchase.
        </p>
      ) : null}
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
  depth,
  assetBaseUrl,
}: {
  group: AlternativeCostLine
  depth: number
  assetBaseUrl: string
}) {
  return (
    <div className="craft-group" style={{ marginLeft: depth * 14 }}>
      <div className="craft-group-head">
        <span>
          Any {group.quantityText} × {group.groupName}
        </span>
        <span className="craft-line-cost">
          {group.lineCost == null ? (
            <span className="craft-fact-label">Material line cost: unknown</span>
          ) : (
            <>
              <span className="craft-fact-label">Material line cost (vendor)</span>{' '}
              <Price assetBaseUrl={assetBaseUrl} copper={group.lineCost} />
            </>
          )}
        </span>
      </div>
      <p className="craft-note">
        Any {group.quantityText} of the following can satisfy this requirement ({group.groupName}):
      </p>
      <ul className="craft-alt-list">
        {group.options.map((option) => (
          <li key={option.name}>{option.name}</li>
        ))}
      </ul>
      {!group.complete ? (
        <p className="craft-note">{group.note}</p>
      ) : null}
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
                  <span>Sell price</span>
                  <strong>
                    {selected.cannotSell
                      ? 'Cannot sell'
                      : (() => {
                          const sellQuotes = labeledSellQuotes(
                            selected.scrapedQuotes ?? [],
                            selected.sellPriceText,
                            selected.cannotSell,
                          )
                          if (sellQuotes.length === 0) {
                            return selected.sellValue != null ? (
                              <bdi className="figure">
                                {formatUnstatedPrice(selected.sellPriceText ?? String(selected.sellValue))}
                              </bdi>
                            ) : (
                              'Sell price unknown'
                            )
                          }
                          if (sellQuotes.length === 1 && sellQuotes[0]!.label === 'Sell price') {
                            return <Price assetBaseUrl={assetBaseUrl} copper={sellQuotes[0]!.copper} />
                          }
                          return (
                            <div className="craft-sell-quote-list">
                              {sellQuotes.map((quote) => (
                                <span className="craft-sell-quote" key={`${quote.label}-${quote.copper}`}>
                                  <span className="craft-fact-label">{quote.label}</span>{' '}
                                  <Price assetBaseUrl={assetBaseUrl} copper={quote.copper} />
                                </span>
                              ))}
                            </div>
                          )
                        })()}
                  </strong>
                </div>
                <div>
                  <span>Material cost to craft</span>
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
              <ItemPriceReferenceLines selected={selected} assetBaseUrl={assetBaseUrl} />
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
