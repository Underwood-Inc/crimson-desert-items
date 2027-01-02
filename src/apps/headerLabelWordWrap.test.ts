import { describe, expect, test } from 'vitest'
import { assertHeaderWrapsOnWordBoundaries } from '../molecules/ui/headerLabelWordWrap.ts'

const BOOTS = 'Scorchflame Leather Boots'

describe('headerLabelWordWrap', () => {
  test('allows breaks between words', () => {
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorchflame', 'Leather Boots'], BOOTS)).not.toThrow()
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorchflame Leather', 'Boots'], BOOTS)).not.toThrow()
    expect(() => assertHeaderWrapsOnWordBoundaries([BOOTS], BOOTS)).not.toThrow()
  })

  test('allows hyphenated intra-word breaks', () => {
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorch-', 'flame Leather Boots'], BOOTS)).not.toThrow()
  })

  test('rejects mid-word breaks without hyphen', () => {
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorchfla', 'me Leather Boots'], BOOTS)).toThrow(/breaks inside/)
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorchflame Leather', 'Boots'], BOOTS)).not.toThrow()
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorchfla', 'me'], BOOTS)).toThrow(/breaks inside|continues/)
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorch', 'flame Leather Boots'], BOOTS)).toThrow(
      /breaks inside|continues/,
    )
  })

  test('skips blank lines and hyphen-only continuations', () => {
    expect(() => assertHeaderWrapsOnWordBoundaries(['', 'Scorchflame Leather Boots'], BOOTS)).not.toThrow()
    expect(() => assertHeaderWrapsOnWordBoundaries(['Scorch-', 'flame Leather Boots'], BOOTS)).not.toThrow()
  })
})