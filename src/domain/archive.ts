import type { Project } from './types'

/**
 * 判断工程是否已归档。
 *
 * 归档以 `archivedAt` 有无为准：字段缺失表示工程未归档。
 * 旧库中的工程没有这个字段，因此不需要数据迁移即可正确判定。
 */
export function isArchived(project: Project): boolean {
  return Boolean(project.archivedAt)
}

/**
 * 把工程拆成活动与归档两组。
 *
 * 活动工程是项目栏展示的那一组，归档工程只在归档页出现。
 * 返回的新数组不修改传入的数组。
 */
export function partitionProjects(projects: readonly Project[]): {
  active: Project[]
  archived: Project[]
} {
  const active: Project[] = []
  const archived: Project[] = []

  for (const project of projects) {
    if (isArchived(project)) {
      archived.push(project)
    } else {
      active.push(project)
    }
  }

  return { active, archived }
}

/**
 * 排序归档工程，最近归档的排在前面。
 *
 * 归档工程的 `order` 表示归档先后，与活动工程的展示顺序含义不同。
 */
export function sortArchivedProjects(projects: readonly Project[]): Project[] {
  return [...projects].sort((a, b) => b.order - a.order)
}
