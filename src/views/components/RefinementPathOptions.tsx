import { cls } from '../cls.ts'
import styles from './RefinementPathOptions.module.scss'
import gaugeStyles from './RefinementGauge.module.scss'
import type { RefinementPathOption } from '../../molecules/catalog/refinementPathPresentation.ts'
import type { RefinementChip } from '../../molecules/catalog/refinementTypes.ts'
import { MaterialTooltipTrigger } from './MaterialTooltipTrigger.tsx'
import { IconImage } from './IconImage.tsx'

function MaterialChip({
  chip,
  materialItemId,
}: {
  chip: RefinementChip
  materialItemId?: (name: string) => string | null
}) {
  const body = (
    <>
      {chip.icon ? <IconImage src={chip.icon} alt="" loading="lazy" /> : null}
      <b>{chip.quantity}</b> {chip.name}
    </>
  )
  if (!materialItemId) {
    return (
      <span className={cls(gaugeStyles, 'refine-chip')} key={`${chip.quantity}-${chip.name}`}>
        {body}
      </span>
    )
  }
  return (
    <MaterialTooltipTrigger
      key={`${chip.quantity}-${chip.name}`}
      name={chip.name}
      materialItemId={materialItemId}
      className={cls(gaugeStyles, 'refine-chip')}
    >
      {body}
    </MaterialTooltipTrigger>
  )
}

function PathOptionCard({
  option,
  materialItemId,
}: {
  option: RefinementPathOption
  materialItemId?: (name: string) => string | null
}) {
  if (option.chips.length === 0 && option.stored.length === 0) return null
  return (
    <div className={cls(styles, 'refine-path-option')} data-path-kind={option.kind}>
      <div className={cls(styles, 'refine-path-option__title')}>{option.title}</div>
      {option.chips.length > 0 ? (
        <div className={cls(gaugeStyles, 'refine-chips', option.kind === 'duplicate_gear' ? 'is-alt' : '')}>
          {option.chips.map((chip) => (
            <MaterialChip key={`${chip.quantity}-${chip.name}`} chip={chip} materialItemId={materialItemId} />
          ))}
        </div>
      ) : null}
      {option.stored.map((text) => (
        <p className={cls(styles, 'refine-path-option__note')} key={text}>
          {text}
        </p>
      ))}
    </div>
  )
}

export interface RefinementPathOptionsProps {
  primary: RefinementPathOption | null
  alternateMaterialSets: RefinementPathOption[]
  duplicateGearOptions: RefinementPathOption[]
  otherOptions: RefinementPathOption[]
  alternativesHeading: string
  materialItemId?: (name: string) => string | null
}

export function RefinementPathOptions({
  primary,
  alternateMaterialSets,
  duplicateGearOptions,
  otherOptions,
  alternativesHeading,
  materialItemId,
}: RefinementPathOptionsProps) {
  const alternates = [...alternateMaterialSets, ...duplicateGearOptions, ...otherOptions]
  if (!primary && alternates.length === 0) return null

  return (
    <div className={cls(styles, 'refine-paths')}>
      {primary ? <PathOptionCard option={primary} materialItemId={materialItemId} /> : null}
      {alternates.length > 0 ? (
        <div className={cls(styles, 'refine-paths__alternates')}>
          <div className={cls(styles, 'refine-paths__alternates-heading')}>{alternativesHeading}</div>
          {alternates.map((option) => (
            <PathOptionCard key={option.key} option={option} materialItemId={materialItemId} />
          ))}
        </div>
      ) : null}
    </div>
  )
}