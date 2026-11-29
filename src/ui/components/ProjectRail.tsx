import type { Project } from '@/domain/types'

export interface ProjectRailProps {
  projects: readonly Project[]
  selectedProjectId: string | null
  onSelect: (projectId: string) => void
  onCreate: () => void
  onRename: (projectId: string) => void
  onDelete: (projectId: string) => void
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
  onRename,
  onDelete,
}: ProjectRailProps) {
  const selected = projects.find((p) => p.id === selectedProjectId)

  return (
    <nav className="project-rail" aria-label="工程列表">
      <h2 className="project-rail__title">工程</h2>

      {/* 窄屏下项目栏收起，用下拉框切换工程 */}
      <select
        className="project-rail__select"
        aria-label="选择工程"
        value={selectedProjectId ?? ''}
        onChange={(event) => {
          if (event.target.value) onSelect(event.target.value)
        }}
      >
        {projects.length === 0 ? <option value="">选择工程</option> : null}
        {projects.map((project) => (
          <option key={project.id} value={project.id}>
            {project.name}
          </option>
        ))}
      </select>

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

      {selected ? (
        <div className="project-rail__actions">
          <button
            type="button"
            className="button button--small"
            onClick={() => onRename(selected.id)}
          >
            重命名工程
          </button>
          <button
            type="button"
            className="button button--small"
            onClick={() => onDelete(selected.id)}
          >
            删除工程
          </button>
        </div>
      ) : null}

      <button type="button" className="project-rail__create" onClick={onCreate}>
        新建工程
      </button>
    </nav>
  )
}
