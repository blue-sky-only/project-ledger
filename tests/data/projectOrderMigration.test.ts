import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { createLedgerDb } from '@/data/db'
import type { Project } from '@/domain/types'

/** 造一个 v1 结构的旧库，里面的工程没有 order 字段 */
async function createLegacyDatabase(name: string): Promise<void> {
  const legacy = new Dexie(name)
  legacy.version(1).stores({
    projects: 'id, name, updatedAt',
    tracks: 'id, projectId, order',
    nodes: 'id, trackId, order, status',
    todos: 'id, nodeId, done',
    issues: 'id, nodeId, status',
  })
  await legacy.open()
  await legacy.table('projects').bulkPut([
    {
      id: 'p2',
      name: '乙工程',
      createdAt: '2026-01-02T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'p1',
      name: '甲工程',
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ])
  await legacy.close()
}

describe('工程顺序字段迁移', () => {
  it('旧库升级后按创建时间回填稠密顺序', async () => {
    const name = `migration-${Date.now()}`
    await createLegacyDatabase(name)

    const db = createLedgerDb(name)
    const projects = (await db.projects.toArray()) as Project[]

    expect(projects.map((project) => [project.id, project.order])).toEqual([
      ['p1', 0],
      ['p2', 1],
    ])

    db.close()
    await Dexie.delete(name)
  })
})
