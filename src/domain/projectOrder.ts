import type { Project } from './types'

/**
 * 按 order 升序排序工程。
 *
 * 返回新数组，不修改传入的数组。
 */
export function sortProjects(projects: readonly Project[]): Project[] {
  return [...projects].sort((a, b) => a.order - b.order)
}

/**
 * 把 order 重排为稠密整数 0..n-1。
 *
 * 顺序已经正确时保留原对象，避免无意义的对象复制。
 */
export function reindexProjects(projects: readonly Project[]): Project[] {
  return projects.map((project, index) =>
    project.order === index ? project : { ...project, order: index },
  )
}

/**
 * 把指定工程移到目标下标。
 *
 * targetIndex 是「移除被移动工程后」的列表下标，取值范围 0..n-1；
 * 越界时夹到有效范围。工程不存在时保持原顺序。
 */
export function moveProjectOrder(
  projects: readonly Project[],
  projectId: string,
  targetIndex: number,
): Project[] {
  const source = projects.find((project) => project.id === projectId)
  if (!source) return [...projects]

  const others = projects.filter((project) => project.id !== projectId)
  if (others.length === 0) return [...projects]

  const index = Math.max(0, Math.min(targetIndex, others.length))
  const reordered = [...others]
  reordered.splice(index, 0, source)

  return reindexProjects(reordered)
}
