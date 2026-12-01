import { describe, expect, it } from 'vitest'
import { isArchived, partitionProjects, sortArchivedProjects } from '@/domain/archive'
import type { Project } from '@/domain/types'

function makeProject(id: string, order: number, archivedAt?: string): Project {
  return {
    id,
    name: id,
    order,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...(archivedAt ? { archivedAt } : {}),
  }
}

describe('工程归档领域规则', () => {
  describe('判定归档状态', () => {
    it('带归档时间的工程已归档', () => {
      expect(isArchived(makeProject('a', 0, '2026-12-02T00:00:00.000Z'))).toBe(true)
    })

    it('没有归档时间的工程未归档', () => {
      expect(isArchived(makeProject('a', 0))).toBe(false)
    })
  })

  describe('拆分活动与归档工程', () => {
    it('按归档状态分成两组', () => {
      const projects = [
        makeProject('a', 0),
        makeProject('b', 1, '2026-12-02T00:00:00.000Z'),
        makeProject('c', 2),
      ]

      const { active, archived } = partitionProjects(projects)

      expect(active.map((project) => project.id)).toEqual(['a', 'c'])
      expect(archived.map((project) => project.id)).toEqual(['b'])
    })

    it('全部未归档时归档组为空', () => {
      const { active, archived } = partitionProjects([makeProject('a', 0)])

      expect(active).toHaveLength(1)
      expect(archived).toHaveLength(0)
    })

    it('拆分不修改传入的数组', () => {
      const projects = [makeProject('a', 0), makeProject('b', 1, '2026-12-02T00:00:00.000Z')]

      partitionProjects(projects)

      expect(projects).toHaveLength(2)
    })
  })

  describe('归档工程排序', () => {
    it('最近归档的排在前面', () => {
      const projects = [
        makeProject('a', 0, '2026-11-20T00:00:00.000Z'),
        makeProject('b', 1, '2026-12-02T00:00:00.000Z'),
      ]

      expect(sortArchivedProjects(projects).map((project) => project.id)).toEqual(['b', 'a'])
    })

    it('排序不修改传入的数组', () => {
      const projects = [
        makeProject('a', 0, '2026-11-20T00:00:00.000Z'),
        makeProject('b', 1, '2026-12-02T00:00:00.000Z'),
      ]

      sortArchivedProjects(projects)

      expect(projects.map((project) => project.id)).toEqual(['a', 'b'])
    })
  })
})
