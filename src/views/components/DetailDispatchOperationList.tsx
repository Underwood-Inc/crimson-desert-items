import { useState } from 'react'
import { cls } from '../cls.ts'
import styles from './DetailDispatchOperationList.module.scss'
import { CATALOG_COPY } from '../../molecules/catalog/catalogCopy.ts'
import type { DispatchOperationView } from '../../molecules/catalog/dispatchOperationsPresentation.ts'

const DEFAULT_VISIBLE = 8

export interface DetailDispatchOperationListProps {
  intro: string
  operations: DispatchOperationView[]
}

export function DetailDispatchOperationList({ intro, operations }: DetailDispatchOperationListProps) {
  const [showAll, setShowAll] = useState(false)
  const needsDisclosure = operations.length > DEFAULT_VISIBLE
  const visible = showAll || !needsDisclosure ? operations : operations.slice(0, DEFAULT_VISIBLE)

  return (
    <div className={cls(styles, 'dispatch-operation-list')}>
      {intro ? <p className={cls(styles, 'dispatch-operation-list__intro')}>{intro}</p> : null}
      <ul className={cls(styles, 'dispatch-operation-list__items')}>
        {visible.map((operation, operationIndex) => (
          <li
            className={cls(styles, 'dispatch-operation-card')}
            key={`${operation.name}-${operation.location}-${operationIndex}`}
          >
            <header className={cls(styles, 'dispatch-operation-card__header')}>
              <div className={cls(styles, 'dispatch-operation-card__titles')}>
                <span className={cls(styles, 'dispatch-operation-card__name')}>{operation.name}</span>
                <span className={cls(styles, 'dispatch-operation-card__location')}>{operation.location}</span>
              </div>
              {operation.chanceLabel ? (
                <span className={cls(styles, 'dispatch-operation-card__chance')}>{operation.chanceLabel}</span>
              ) : null}
            </header>
            {operation.details.length > 0 ? (
              <ul className={cls(styles, 'dispatch-operation-card__details')}>
                {operation.details.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            ) : null}
            {operation.costs.length > 0 ? (
              <dl className={cls(styles, 'dispatch-operation-card__costs')}>
                <dt className={cls(styles, 'dispatch-operation-card__costs-label')}>Required currency</dt>
                {operation.costs.map((cost) => (
                  <div className={cls(styles, 'dispatch-operation-card__cost-row')} key={`${cost.label}-${cost.amount}`}>
                    <dd className={cls(styles, 'dispatch-operation-card__cost-name')}>{cost.label}</dd>
                    <dd className={cls(styles, 'dispatch-operation-card__cost-amount')}>{cost.amount}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {operation.requirements.length > 0 ? (
              <div className={cls(styles, 'dispatch-operation-card__requirements')}>
                <span className={cls(styles, 'dispatch-operation-card__requirements-label')}>Requirements</span>
                <ul>
                  {operation.requirements.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {needsDisclosure ? (
        <button
          type="button"
          className={cls(styles, 'dispatch-operation-list__disclosure')}
          onClick={() => setShowAll((value) => !value)}
          aria-expanded={showAll}
        >
          {showAll ? CATALOG_COPY.dispatchShowFewer : CATALOG_COPY.dispatchExpandAll(operations.length)}
        </button>
      ) : null}
    </div>
  )
}