import { DetailCard } from '../components/DetailCard.tsx'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { categoryLabel } from '../../molecules/catalog/categoryLabels.ts'
import { rarityClass } from '../../molecules/catalog/rarityClass.ts'
import { iconUrl } from '../../molecules/catalog/publicAssets.ts'
import { currencyIconPath, type StatedCurrency } from '../../molecules/catalog/currency.ts'
import { publicAssetUrl } from '../../molecules/catalog/publicAssets.ts'
import {
  MATERIAL_RESTORED_SECTION_TITLES,
  buildRichTooltipSections,
  type RichTooltipContext,
} from '../../molecules/catalog/richTooltipSections.tsx'
import { silverCurrencySearchDisclosure } from '../../molecules/catalog/silverCurrencyLookup.ts'
import type { DetailSection } from '../components/DetailCard.tsx'
import { CurrencyConversionSection } from '../components/CurrencyConversionSection.tsx'
import type { ItemRecord } from '../../atoms/itemRecord.ts'
import type { TooltipPresentation } from '../../atoms/tooltipTarget.ts'

function currencyConversionSection(assetBaseUrl: string): DetailSection {
  return {
    kind: 'node',
    title: CATALOG_COPY.currencyConversion,
    node: <CurrencyConversionSection assetBaseUrl={assetBaseUrl} />,
  }
}

interface RichTooltipDetailProps extends RichTooltipContext {
  presentation: TooltipPresentation
  item: ItemRecord | null
  currencyUnit?: StatedCurrency
  categoryImageUrl: string | null
}

function currencyHeaderImage(unit: StatedCurrency, assetBaseUrl: string, item: ItemRecord | null): string | null {
  if (item?.icon) return iconUrl(item.icon, assetBaseUrl)
  return publicAssetUrl(currencyIconPath(unit), assetBaseUrl)
}

function currencyTitle(unit: StatedCurrency, item: ItemRecord | null): string {
  if (unit === 'copper' && item) return item.name
  return unit === 'silver' ? CATALOG_COPY.silverCoin : CATALOG_COPY.copperCoin
}

export function RichTooltipDetail({
  presentation,
  item,
  currencyUnit,
  categoryImageUrl,
  ...context
}: RichTooltipDetailProps) {
  if (presentation === 'currency' && currencyUnit) {
    const leading: DetailSection[] = [currencyConversionSection(context.assetBaseUrl)]
    const silverOnly: DetailSection[] =
      currencyUnit === 'silver' && item == null
        ? [
            {
              kind: 'text',
              title: CATALOG_COPY.storedCurrencyData,
              text: silverCurrencySearchDisclosure(),
            },
          ]
        : []
    const sections =
      item != null
        ? buildRichTooltipSections(item, context, {
            restoredSectionTitles: MATERIAL_RESTORED_SECTION_TITLES,
            leadingSections: leading,
            unknownAcquisitionText: CATALOG_COPY.materialAcquisitionUnknown,
          })
        : [...leading, ...silverOnly]

    return (
      <DetailCard
        title={currencyTitle(currencyUnit, item)}
        titleClassName={item ? rarityClass(item.rarity) : undefined}
        metaLines={
          item
            ? [
                {
                  text: [item.rarity, item.tier, item.subcategory ?? categoryLabel(item.category)]
                    .filter(Boolean)
                    .join(' · '),
                  imageUrl: categoryImageUrl,
                  missingImageText: categoryImageUrl ? undefined : CATALOG_COPY.noCategoryImage,
                },
              ]
            : []
        }
        imageUrl={currencyHeaderImage(currencyUnit, context.assetBaseUrl, item)}
        imageFallback={currencyUnit === 'silver' ? 'Ag' : 'Cu'}
        sections={sections}
        className={item ? rarityClass(item.rarity) : 'is-currency-tooltip'}
      />
    )
  }

  if (!item) {
    return (
      <DetailCard
        title={CATALOG_COPY.emptyValue}
        metaLines={[]}
        imageUrl={null}
        imageFallback="?"
        sections={[
          {
            kind: 'text',
            title: CATALOG_COPY.acquisition,
            text: CATALOG_COPY.materialAcquisitionUnknown,
          },
        ]}
      />
    )
  }

  const sections = buildRichTooltipSections(item, context, {
    unknownAcquisitionText: CATALOG_COPY.materialAcquisitionUnknown,
  })

  const usable =
    item.usableBy.length > 0
      ? `${CATALOG_COPY.usableBy} ${item.usableBy.join(', ')}`
      : CATALOG_COPY.noCharacterRestriction

  return (
    <DetailCard
      title={item.name}
      titleClassName={rarityClass(item.rarity)}
      metaLines={[
        {
          text: [item.rarity, item.tier, item.subcategory ?? categoryLabel(item.category)]
            .filter(Boolean)
            .join(' · '),
          imageUrl: categoryImageUrl,
          missingImageText: categoryImageUrl ? undefined : CATALOG_COPY.noCategoryImage,
        },
        `${usable}${item.flags.isDlc ? ` · ${CATALOG_COPY.dlc}` : ''}${
          item.flags.isQuestReward ? ` · ${CATALOG_COPY.questReward}` : ''
        }`,
      ]}
      imageUrl={iconUrl(item.icon, context.assetBaseUrl)}
      imageFallback={item.name.slice(0, 1) || '?'}
      sections={sections}
      className={rarityClass(item.rarity)}
    />
  )
}