import { describe, expect, it } from 'vitest'
import { moveProjectOrder, reindexProjects, sortProjects } from '@/domain/projectOrder'
import type { Project } from '@/domain/types'

function makeProject(id: string, order: number): Project {
  return {
    id,
    name: id,
    order,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }
}

describe('工程排序领域规则', () => {
  it('按 order 升序排序', () => {
    const projects = [makeProject('b', 1), makeProject('a', 0)]

    expect(sortProjects(projects).map((project) => project.id)).toEqual(['a', 'b'])
  })

  it('排序不修改传入的数组', () => {
    const projects = [makeProject('b', 1), makeProject('a', 0)]

    sortProjects(projects)

    expect(projects.map((project) => project.id)).toEqual(['b', 'a'])
  })

  it('重排为稠密整数', () => {
    const projects = [makeProject('a', 5), makeProject('b', 9)]

    expect(reindexProjects(projects).map((project) => project.order)).toEqual([0, 1])
  })

  it('把工程移到目标下标', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1), makeProject('c', 2)]

    const moved = moveProjectOrder(projects, 'a', 2)

    expect(moved.map((project) => project.id)).toEqual(['b', 'c', 'a'])
    expect(moved.map((project) => project.order)).toEqual([0, 1, 2])
  })

  it('移动到原位时顺序保持不变', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1), makeProject('c', 2)]

    const moved = moveProjectOrder(projects, 'b', 1)

    expect(moved.map((project) => project.id)).toEqual(['a', 'b', 'c'])
    expect(moved.map((project) => project.order)).toEqual([0, 1, 2])
  })

  it('目标下标越界时夹到有效范围', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1), makeProject('c', 2)]

    expect(moveProjectOrder(projects, 'a', 99).map((project) => project.id)).toEqual(['b', 'c', 'a'])
    expect(moveProjectOrder(projects, 'c', -5).map((project) => project.id)).toEqual(['c', 'a', 'b'])
  })

  it('工程不存在时保持原顺序', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1)]

    expect(moveProjectOrder(projects, 'x', 0).map((project) => project.id)).toEqual(['a', 'b'])
  })

  it('移动不修改传入的数组', () => {
    const projects = [makeProject('a', 0), makeProject('b', 1)]

    moveProjectOrder(projects, 'a', 1)

    expect(projects.map((project) => project.id)).toEqual(['a', 'b'])
  })
})
