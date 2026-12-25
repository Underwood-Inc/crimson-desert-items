import { cls } from '../cls.ts'
import styles from './RefinementPathsOverview.module.scss'
import type { RefinementLevelView } from '../../molecules/catalog/refinementTypes.ts'
import {
  buildLevelPaths,
  levelHasPathChoices,
  type RefinementPathCopy,
} from '../../molecules/catalog/refinementPathPresentation.ts'
import { RefinementPathOptions } from './RefinementPathOptions.tsx'

export interface RefinementPathsOverviewProps {
  title: string
  levels: RefinementLevelView[]
  pathCopy: RefinementPathCopy
  alternativesHeading: string
  fusionNote?: string
  materialItemId?: (name: string) => string | null
}

export function RefinementPathsOverview({
  title,
  levels,
  pathCopy,
  alternativesHeading,
  fusionNote,
  materialItemId,
}: RefinementPathsOverviewProps) {
  const steps = levels
    .map((level) => ({ level, paths: buildLevelPaths(level, pathCopy) }))
    .filter((entry) => levelHasPathChoices(entry.paths))

  if (steps.length === 0 && !fusionNote) return null

  return (
    <section className={cls(styles, 'refine-paths-overview')} aria-labelledby="refine-paths-overview-title">
      <h3 id="refine-paths-overview-title">{title}</h3>
      {fusionNote ? <p className={cls(styles, 'refine-paths-overview__fusion')}>{fusionNote}</p> : null}
      <div className={cls(styles, 'refine-paths-overview__steps')}>
        {steps.map(({ level, paths }) => (
          <details key={level.level} className={cls(styles, 'refine-paths-overview__step')} open={steps.length <= 3}>
            <summary className={cls(styles, 'refine-paths-overview__summary')}>
              <span className={cls(styles, 'refine-paths-overview__step-label')}>{paths.stepLabel}</span>
              {paths.primary ? (
                <span className={cls(styles, 'refine-paths-overview__step-hint')}>{paths.primary.title}</span>
              ) : null}
            </summary>
            <RefinementPathOptions
              primary={paths.primary}
              alternateMaterialSets={paths.alternateMaterialSets}
              duplicateGearOptions={paths.duplicateGearOptions}
              otherOptions={paths.otherOptions}
              alternativesHeading={alternativesHeading}
              materialItemId={materialItemId}
            />
          </details>
        ))}
      </div>
    </section>
  )
}