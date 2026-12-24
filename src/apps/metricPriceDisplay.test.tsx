/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest'
import { render } from '@testing-library/react'
import { MetricPrice } from '../views/components/Price.tsx'

describe('MetricPrice silver unit', () => {
  test('treats stored metric values as copper', () => {
    const { container } = render(<MetricPrice value={1510} unit="silver" assetBaseUrl="/" />)
    expect(container.textContent).toContain('15.1')
    expect(container.textContent).not.toContain('1510')
  })
})