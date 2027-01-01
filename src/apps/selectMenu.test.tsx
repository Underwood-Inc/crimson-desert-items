/** @vitest-environment jsdom */
import { afterEach, describe, expect, test, vi } from 'vitest'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SelectMenu } from '../views/components/SelectMenu.tsx'
import styles from '../views/components/SelectMenu.module.scss'
import { CATALOG_COPY } from '../molecules/catalog/catalogCopy.ts'

describe('SelectMenu', () => {
  afterEach(() => {
    cleanup()
  })

  const options = [
    { value: '', label: CATALOG_COPY.noMetric },
    { value: 'attack', label: 'Attack' },
    { value: 'defense', label: 'Defense' },
  ]

  test('binds CSS module classes on dropdown options (not unstyled native buttons)', async () => {
    const user = userEvent.setup()
    render(
      <SelectMenu
        ariaLabel="Metric"
        value=""
        options={options}
        searchable
        searchPlaceholder={CATALOG_COPY.searchMetrics}
        emptySearchLabel={CATALOG_COPY.selectNoMatches}
        onChange={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Metric' }))
    const listbox = screen.getByRole('listbox')
    const noMetric = within(listbox).getByRole('option', { name: CATALOG_COPY.noMetric })

    expect(noMetric.className).toContain(styles['portal-select-option'])
    expect(noMetric.className).toContain(styles['is-selected'])
    expect(noMetric.className).not.toBe('portal-select-option is-selected')
  })

  test('selects option with click and closes the listbox', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(
      <SelectMenu
        ariaLabel="Metric"
        value=""
        options={options}
        onChange={onChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Metric' }))
    await user.click(screen.getByRole('option', { name: 'Attack' }))
    expect(onChange).toHaveBeenCalledWith('attack')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  test('shows dark-themed empty search state instead of orphan buttons', async () => {
    const user = userEvent.setup()
    render(
      <SelectMenu
        ariaLabel="Metric"
        value=""
        options={options}
        searchable
        emptySearchLabel={CATALOG_COPY.selectNoMatches}
        onChange={() => {}}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Metric' }))
    await user.type(screen.getByPlaceholderText('Search...'), 'zzzz-not-found')

    expect(screen.queryByRole('option')).toBeNull()
    const empty = screen.getByRole('status')
    expect(empty).toHaveTextContent(CATALOG_COPY.selectNoMatches)
    expect(empty.className).toContain(styles['portal-select-empty'])
  })
})