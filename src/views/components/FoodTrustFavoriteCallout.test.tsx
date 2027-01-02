/** @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, test } from 'vitest'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import { FoodTrustFavoriteCallout } from './FoodTrustFavoriteCallout.tsx'

afterEach(() => cleanup())

describe('FoodTrustFavoriteCallout', () => {
  test('renders labeled favorite with linked item and points badge', () => {
    render(
      <FoodTrustFavoriteCallout
        name="Golden Apple"
        points={100}
        assetBaseUrl="/"
        materialItemId={() => 'golden-apple'}
        materialIcon={() => 'icons/golden-apple.png'}
      />,
    )
    expect(screen.getByText(CATALOG_COPY.foodTrustFavoriteLabel)).toBeTruthy()
    expect(screen.getByText('Golden Apple')).toBeTruthy()
    expect(screen.getByText('+100')).toBeTruthy()
  })
})