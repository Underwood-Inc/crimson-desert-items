import { describe, expect, test } from 'vitest'
import {
  detailSectionBadgeLabel,
  embeddedDetailSectionDefaultExpanded,
} from '../molecules/catalog/embeddedDetailAccordion.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

describe('embedded detail accordion defaults', () => {
  test('core summary sections start expanded', () => {
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.description)).toBe(true)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.sellPrice)).toBe(true)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.metrics)).toBe(true)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.refinement)).toBe(true)
  })

  test('dense list sections start collapsed', () => {
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.acquisition)).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('Locations')).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.mapPoints)).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('Crafting Recipes')).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.refinementAlternatives)).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded(CATALOG_COPY.abyssGear)).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('Dispatch Operations')).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('Can Be Crafted Into')).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('From Items in Your Bag')).toBe(false)
    expect(embeddedDetailSectionDefaultExpanded('From Objects in the World')).toBe(false)
  })

  test('formats contextual count badges', () => {
    expect(detailSectionBadgeLabel('Crafting Recipes', 8)).toBe('8 recipes')
    expect(detailSectionBadgeLabel(CATALOG_COPY.mapPoints, 14)).toBe('14 points')
    expect(detailSectionBadgeLabel('Locations', 12)).toBe('12')
    expect(detailSectionBadgeLabel('NPC Trust Reward', 133)).toBe('133 NPCs')
    expect(detailSectionBadgeLabel('Dropped By', 20)).toBe('20 sources')
    expect(detailSectionBadgeLabel('Dispatch Operations', 8)).toBe('8 operations')
  })
})