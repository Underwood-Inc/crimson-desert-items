import type { MetricUnit } from './metricUnit.ts'

export interface MetricDefinition {
  key: string
  label: string
  unit: MetricUnit
  group: string
  higherIsBetter: boolean
  itemCount: number
}
