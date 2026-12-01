import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { createLedgerDb } from '@/data/db'
import type { Project } from '@/domain/types'

/** 旧版本工程的最小结构：没有 order 字段 */
interface LegacyProject {
  id: string
  name: string
  createdAt: string
  updatedAt: string
}

/** 造一个 v1 结构的旧库，里面的工程没有 order 字段 */
async function createLegacyDatabase(name: string, projects: LegacyProject[]): Promise<void> {
  const legacy = new Dexie(name)
  legacy.version(1).stores({
    projects: 'id, name, updatedAt',
    tracks: 'id, projectId, order',
    nodes: 'id, trackId, order, status',
    todos: 'id, nodeId, done',
    issues: 'id, nodeId, status',
  })
  await legacy.open()
  await legacy.table('projects').bulkPut(projects)
  await legacy.close()
}

/** 让旧库升级到当前版本并读出全部工程 */
async function upgradeAndRead(name: string): Promise<Project[]> {
  await createLegacyDatabase(name, LEGACY_PROJECTS)
  const db = createLedgerDb(name)
  try {
    return (await db.projects.toArray()) as Project[]
  } finally {
    db.close()
  }
}

/** 按 order 升序排列后的工程 id 序列 */
function idsByOrder(projects: Project[]): string[] {
  return [...projects].sort((a, b) => a.order - b.order).map((project) => project.id)
}

/** 旧库夹具：id 的字典序与创建时间顺序刻意相反，防止「按 id 回填」的实现蒙混过关 */
const LEGACY_PROJECTS: LegacyProject[] = [
  {
    id: 'p1',
    name: '甲工程',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
  {
    id: 'p2',
    name: '乙工程',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
]

/** 三个工程的旧库夹具：id 顺序为 p1、p2、p3，创建时间顺序为 p2、p3、p1 */
const LEGACY_PROJECTS_THREE: LegacyProject[] = [
  {
    id: 'p1',
    name: '甲工程',
    createdAt: '2026-01-03T00:00:00.000Z',
    updatedAt: '2026-01-03T00:00:00.000Z',
  },
  {
    id: 'p2',
    name: '乙工程',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'p3',
    name: '丙工程',
    createdAt: '2026-01-02T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  },
]

describe('工程顺序字段迁移', () => {
  it('旧库升级后按创建时间回填顺序，与主键顺序无关', async () => {
    const name = `migration-order-${Date.now()}`
    try {
      const projects = await upgradeAndRead(name)

      // p2 创建得更早，order 必须更小；若实现按主键 id 回填，这里会得到 p1、p2。
      expect(idsByOrder(projects)).toEqual(['p2', 'p1'])
      expect(projects.find((project) => project.id === 'p2')?.order).toBe(0)
      expect(projects.find((project) => project.id === 'p1')?.order).toBe(1)
    } finally {
      await Dexie.delete(name)
    }
  })

  it('旧库升级后回填的顺序稠密无空洞', async () => {
    const name = `migration-dense-${Date.now()}`
    try {
      await createLegacyDatabase(name, LEGACY_PROJECTS_THREE)
      const db = createLedgerDb(name)
      let projects: Project[]
      try {
        projects = (await db.projects.toArray()) as Project[]
      } finally {
        db.close()
      }

      // 创建时间顺序为 p2、p3、p1
      expect(idsByOrder(projects)).toEqual(['p2', 'p3', 'p1'])

      const orders = projects.map((project) => project.order)
      // 稠密 0..n-1：无重复、无空洞
      expect([...orders].sort((a, b) => a - b)).toEqual([0, 1, 2])
      expect(new Set(orders).size).toBe(3)
    } finally {
      await Dexie.delete(name)
    }
  })

  it('带时区偏移的创建时间按真实时间先后回填', async () => {
    const name = `migration-tz-${Date.now()}`
    const legacyProjects: LegacyProject[] = [
      {
        id: 'p1',
        name: '甲工程',
        // 实际时间为 2026-01-01T00:00:00Z，比 p2 更早
        createdAt: '2026-01-01T08:00:00+08:00',
        updatedAt: '2026-01-01T08:00:00+08:00',
      },
      {
        id: 'p2',
        name: '乙工程',
        createdAt: '2026-01-01T01:00:00.000Z',
        updatedAt: '2026-01-01T01:00:00.000Z',
      },
    ]
    try {
      await createLegacyDatabase(name, legacyProjects)
      const db = createLedgerDb(name)
      let projects: Project[]
      try {
        projects = (await db.projects.toArray()) as Project[]
      } finally {
        db.close()
      }

      expect(idsByOrder(projects)).toEqual(['p1', 'p2'])
    } finally {
      await Dexie.delete(name)
    }
  })
})
