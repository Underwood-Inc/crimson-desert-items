import { describe, expect, test } from 'vitest'
import { radarAxisLabelLines } from './radarAxisLabel.ts'

describe('radarAxisLabelLines', () => {
  test('keeps short labels on one line', () => {
    expect(radarAxisLabelLines('Attack')).toEqual(['Attack'])
  })

  test('splits long labels at a word boundary', () => {
    expect(radarAxisLabelLines('Lightning Resistance')).toEqual(['Lightning', 'Resistance'])
  })
})