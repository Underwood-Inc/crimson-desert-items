/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { RefinementGauge } from '../views/components/RefinementGauge.tsx'
import gaugeStyles from '../views/components/RefinementGauge.module.scss'
import { byModuleClass } from '../plugs/cssModuleTest.ts'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

const baseProps = {
  title: 'Refinement',
  interactive: true,
  minLevel: 0,
  maxLevel: 10,
  minLabel: '+0',
  maxLabel: '+10',
  level: 10,
  readout: {
    level: 10,
    label: '+10',
    reachedFrom: '+9',
    stats: [],
    statText: [],
    materials: [],
    materialText: [],
    materialSets: [],
    alternatives: [],
    priceLabel: 'Silver Price',
    price: null,
    priceSilver: 28675,
    extra: [],
    storedLevels: [],
    notes: [],
  },
  curves: [],
  altLevels: [1, 2],
  artifactLevel: 5,
  leftover: [],
  statsLabel: 'Stats',
  materialsLabel: 'Materials',
  orLabel: 'Or',
  alternativesHeading: CATALOG_COPY.refinementAlternativePaths,
  pathCopy: {
    materialsPath: CATALOG_COPY.refinementMaterialsPath,
    duplicateGearPath: CATALOG_COPY.refinementDuplicateGearPath,
    alternativePath: CATALOG_COPY.refinementAlternativePath,
    refinementStep: CATALOG_COPY.refinementStepLabel,
  },
  reachedFromLabel: 'Reached from',
  altMarkerLabel: 'Duplicate path',
  artifactMarkerLabel: 'Artifact',
  assetBaseUrl: '/',
}

describe('RefinementGauge slider layout', () => {
  test('centers thumb on track via ratio custom property at max level', () => {
    const { container } = render(<RefinementGauge {...baseProps} />)
    const track = byModuleClass(container, gaugeStyles, 'refine-track')
    expect(track).toBeTruthy()
    const ratio = (track as HTMLElement).style.getPropertyValue('--refine-thumb-ratio')
    expect(Number(ratio)).toBeCloseTo(0.9545, 3)
    expect(byModuleClass(container, gaugeStyles, 'refine-thumb')).toBeTruthy()
    expect(byModuleClass(container, gaugeStyles, 'refine-ends')?.textContent).toContain('+10')
  })

  test('updates thumb ratio for mid refinement level', () => {
    const { container } = render(<RefinementGauge {...baseProps} level={5} readout={{ ...baseProps.readout, level: 5, label: '+5' }} />)
    const track = byModuleClass(container, gaugeStyles, 'refine-track') as HTMLElement
    const ratio = Number(track.style.getPropertyValue('--refine-thumb-ratio'))
    expect(ratio).toBeCloseTo(0.5, 2)
  })
})