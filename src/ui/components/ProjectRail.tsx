import { useState } from 'react'
import type { Project } from '@/domain/types'
import { ProjectMenu } from './ProjectMenu'
import { RailMenu, type RailMenuAnchor } from './RailMenu'

export interface ProjectRailProps {
  projects: readonly Project[]
  selectedProjectId: string | null
  onSelect: (projectId: string) => void
  onCreate: () => void
  onRename: (projectId: string) => void
  onDelete: (projectId: string) => void
  /** 导出全量备份文件 */
  onExportBackup: () => void
  /** 触发选择备份文件 */
  onRequestImportBackup: () => void
  /** 触发选择项目文件夹（不支持目录 API 时） */
  onRequestFolderImport: () => void
  /** 浏览器是否支持项目目录 */
  directorySupported: boolean
  /** 当前绑定的项目根目录名 */
  directoryName: string | null
  /** 项目目录的授权状态 */
  directoryPermission: PermissionState | 'unknown'
  onSelectDirectory: () => void
  onReauthorizeDirectory: () => void
  onImportDirectory: () => void
}

/**
 * 左侧项目栏。
 *
 * 分为固定标题、独立滚动的工程列表与底部固定条三段：
 * 工程数量增长时只滚动列表，底部的新建入口与齿轮入口始终可见。
 * 工程的重命名与删除由右键菜单或工程项上的「⋯」按钮呼出。
 */
export function ProjectRail({
  projects,
  selectedProjectId,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: ProjectRailProps) {
  /** 当前展开的工程菜单 */
  const [menu, setMenu] = useState<{ projectId: string; anchor: RailMenuAnchor } | null>(null)
  const menuProject = menu ? projects.find((project) => project.id === menu.projectId) : undefined

  return (
    <nav className="project-rail" aria-label="工程列表">
      <h2 className="project-rail__title">工程</h2>

      {/* 窄屏下项目栏收起为顶部下拉选择 */}
      <div className="project-rail__compact">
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
      </div>

      <ul className="project-rail__list">
        {projects.map((project) => (
          <li key={project.id} className="project-rail__entry">
            <button
              type="button"
              className={
                project.id === selectedProjectId
                  ? 'project-rail__item project-rail__item--active'
                  : 'project-rail__item'
              }
              aria-current={project.id === selectedProjectId ? 'true' : undefined}
              onClick={() => onSelect(project.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                setMenu({
                  projectId: project.id,
                  anchor: { kind: 'point', x: event.clientX, y: event.clientY },
                })
              }}
            >
              {project.name}
            </button>

            <button
              type="button"
              className="project-rail__more"
              aria-label={`${project.name} 的更多操作`}
              aria-haspopup="menu"
              onClick={(event) => {
                setMenu({
                  projectId: project.id,
                  anchor: { kind: 'element', element: event.currentTarget },
                })
              }}
            >
              ⋯
            </button>
          </li>
        ))}
      </ul>

      <div className="project-rail__footer">
        <button
          type="button"
          className="project-rail__create"
          aria-label="新建工程"
          onClick={onCreate}
        >
          <span aria-hidden="true">＋</span>新建工程
        </button>

        <button
          type="button"
          className="project-rail__gear"
          aria-label="数据与目录设置"
          aria-haspopup="menu"
          aria-expanded={false}
        >
          ⚙
        </button>
      </div>

      {menu && menuProject ? (
        <RailMenu
          anchor={menu.anchor}
          placement="below"
          label="工程操作"
          onClose={() => setMenu(null)}
        >
          <ProjectMenu
            projectName={menuProject.name}
            onRename={() => {
              const projectId = menu.projectId
              setMenu(null)
              onRename(projectId)
            }}
            onDelete={() => {
              const projectId = menu.projectId
              setMenu(null)
              onDelete(projectId)
            }}
          />
        </RailMenu>
      ) : null}
    </nav>
  )
}
