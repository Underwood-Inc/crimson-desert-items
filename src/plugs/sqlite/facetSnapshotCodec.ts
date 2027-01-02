import type { CatalogFacetSnapshot, FacetCounts } from '../../atoms/catalogFacets.ts'

export interface SerializedFacetCounts {
  category: Record<string, number>
  subcategory: Record<string, number>
  rarity: Record<string, number>
  usableOn: Record<string, number>
  metric: Record<string, number>
  character: Record<string, number>
  dlc: Record<string, number>
  quest: Record<string, number>
  acquisitionStatus: Record<string, number>
}

export interface SerializedFacetSnapshot {
  totalMatching: number
  counts: SerializedFacetCounts
}

function mapFromRecord(record: Record<string, number>): Map<string, number> {
  return new Map(Object.entries(record))
}

export function serializeFacetSnapshot(snapshot: CatalogFacetSnapshot): SerializedFacetSnapshot {
  return {
    totalMatching: snapshot.totalMatching,
    counts: {
      category: Object.fromEntries(snapshot.counts.category),
      subcategory: Object.fromEntries(snapshot.counts.subcategory),
      rarity: Object.fromEntries(snapshot.counts.rarity),
      usableOn: Object.fromEntries(snapshot.counts.usableOn),
      metric: Object.fromEntries(snapshot.counts.metric),
      character: Object.fromEntries(snapshot.counts.character),
      dlc: Object.fromEntries(snapshot.counts.dlc),
      quest: Object.fromEntries(snapshot.counts.quest),
      acquisitionStatus: Object.fromEntries(snapshot.counts.acquisitionStatus),
    },
  }
}

export function deserializeFacetSnapshot(serialized: SerializedFacetSnapshot): CatalogFacetSnapshot {
  const counts: FacetCounts = {
    category: mapFromRecord(serialized.counts.category),
    subcategory: mapFromRecord(serialized.counts.subcategory),
    rarity: mapFromRecord(serialized.counts.rarity),
    usableOn: mapFromRecord(serialized.counts.usableOn),
    metric: mapFromRecord(serialized.counts.metric),
    character: mapFromRecord(serialized.counts.character),
    dlc: mapFromRecord(serialized.counts.dlc) as FacetCounts['dlc'],
    quest: mapFromRecord(serialized.counts.quest) as FacetCounts['quest'],
    acquisitionStatus: mapFromRecord(serialized.counts.acquisitionStatus),
  }
  return { totalMatching: serialized.totalMatching, counts }
}