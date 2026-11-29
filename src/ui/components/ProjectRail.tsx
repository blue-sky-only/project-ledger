import type { Project } from '@/domain/types'

export interface ProjectRailProps {
  projects: readonly Project[]
  selectedProjectId: string | null
  onSelect: (projectId: string) => void
  onCreate: () => void
}

/**
 * 左侧项目栏。
 *
 * 列出全部工程，当前工程高亮并以左侧竖条标识。
 */
export function ProjectRail({
  projects,
  selectedProjectId,
  onSelect,
  onCreate,
}: ProjectRailProps) {
  return (
    <nav className="project-rail" aria-label="工程列表">
      <h2 className="project-rail__title">工程</h2>
      <ul className="project-rail__list">
        {projects.map((project) => (
          <li key={project.id}>
            <button
              type="button"
              className={
                project.id === selectedProjectId
                  ? 'project-rail__item project-rail__item--active'
                  : 'project-rail__item'
              }
              aria-current={project.id === selectedProjectId ? 'true' : undefined}
              onClick={() => onSelect(project.id)}
            >
              {project.name}
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="project-rail__create" onClick={onCreate}>
        新建工程
      </button>
    </nav>
  )
}