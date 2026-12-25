import { describe, expect, test } from 'vitest'
import { openNodeSqlite } from '../plugs/sqlite/nodeSqlite.ts'
import { SqliteItemCatalog } from '../plugs/sqlite/itemCatalog.ts'
import { mergeItemSections } from '../molecules/catalog/sectionMerge.ts'
import { presentSection } from '../molecules/catalog/sectionView.ts'
import { parseNpcTrustRewardTokens } from '../molecules/catalog/compactListPresentation.ts'

const catalog = new SqliteItemCatalog(
  openNodeSqlite(new URL('../../public/data/crimson-desert-items.sqlite', import.meta.url).pathname),
)

describe('NPC Trust Reward presentation', () => {
  test('parses npc / location / chance triplets without title or bare count lines', () => {
    const item = catalog.getItemDetail('iron-ore')
    const section = mergeItemSections(item!.sections).find((entry) => entry.title === 'NPC Trust Reward')
    expect(section).toBeTruthy()
    const parsed = parseNpcTrustRewardTokens(section!.lineTokens)
    expect(parsed.rows.length).toBeGreaterThan(3)
    expect(parsed.rows[0]).toEqual({
      npc: 'Confined Slave',
      location: 'Perwin Quarry',
      chanceLabel: '24% chance',
    })
    const presented = presentSection(section!)
    expect(presented.entries.some((entry) => entry.kind === 'line' && entry.text === 'NPC Trust Reward')).toBe(
      false,
    )
    const list = presented.entries.find((entry) => entry.kind === 'npcTrustList')
    expect(list?.kind).toBe('npcTrustList')
    if (list?.kind === 'npcTrustList') {
      expect(list.rows.length).toBe(parsed.rows.length)
    }
  })
})