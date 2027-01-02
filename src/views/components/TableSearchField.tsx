import { useId } from 'react'
import { cls } from '../cls.ts'
import styles from './TableSearchField.module.scss'

export interface TableSearchFieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  inputId?: string
  /** Extra accessible label when placeholder alone is insufficient. */
  label?: string
}

export function TableSearchField({
  value,
  onChange,
  placeholder = 'Search rows',
  inputId,
  label = 'Filter table rows',
}: TableSearchFieldProps) {
  const generatedId = useId()
  const id = inputId ?? generatedId
  return (
    <div className={cls(styles, 'table-search-field')}>
      <label className={cls(styles, 'table-search-field__label')} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        data-testid="table-search-input"
        className={cls(styles, 'table-search-field__input')}
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
        spellCheck={false}
      />
    </div>
  )
}