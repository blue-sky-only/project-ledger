import { useRef, useState } from 'react'
import type { Project } from '@/domain/types'
import type { ThemePreference } from '@/domain/theme'
import { GearPanel } from './GearPanel'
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
  /** 当前的主题偏好 */
  themePreference: ThemePreference
  /** 切换主题偏好 */
  onChangeTheme: (preference: ThemePreference) => void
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
  onExportBackup,
  onRequestImportBackup,
  onRequestFolderImport,
  directorySupported,
  directoryName,
  directoryPermission,
  onSelectDirectory,
  onReauthorizeDirectory,
  onImportDirectory,
  themePreference,
  onChangeTheme,
}: ProjectRailProps) {
  /** 当前展开的工程菜单 */
  const [menu, setMenu] = useState<{ projectId: string; anchor: RailMenuAnchor } | null>(null)
  const menuProject = menu ? projects.find((project) => project.id === menu.projectId) : undefined
  /** 齿轮面板是否展开 */
  const [gearOpen, setGearOpen] = useState(false)
  /** 齿轮按钮元素，作为面板的定位锚点 */
  const gearRef = useRef<HTMLButtonElement | null>(null)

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

        {/* 窄屏没有工程列表，用这个入口呼出当前工程的菜单 */}
        <button
          type="button"
          className="project-rail__compact-more"
          aria-label="当前工程的更多操作"
          aria-haspopup="menu"
          disabled={selectedProjectId === null}
          onClick={(event) => {
            if (!selectedProjectId) return
            setGearOpen(false)
            const element = event.currentTarget
            setMenu((current) =>
              current?.projectId === selectedProjectId
                ? null
                : { projectId: selectedProjectId, anchor: { kind: 'element', element } },
            )
          }}
        >
          ⋯
        </button>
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
                setGearOpen(false)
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
                setGearOpen(false)
                const element = event.currentTarget
                // 再次点击同一个「⋯」按钮时收起菜单
                setMenu((current) =>
                  current?.projectId === project.id
                    ? null
                    : { projectId: project.id, anchor: { kind: 'element', element } },
                )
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
          aria-label="设置"
          aria-haspopup="menu"
          aria-expanded={gearOpen}
          ref={gearRef}
          onClick={() => {
            setMenu(null)
            setGearOpen((open) => !open)
          }}
        >
          ⚙
        </button>
      </div>

      {gearOpen && gearRef.current ? (
        <RailMenu
          anchor={{ kind: 'element', element: gearRef.current }}
          placement="right"
          label="设置"
          onClose={() => setGearOpen(false)}
        >
          <GearPanel
            themePreference={themePreference}
            onChangeTheme={onChangeTheme}
            directorySupported={directorySupported}
            directoryName={directoryName}
            directoryPermission={directoryPermission}
            onSelectDirectory={onSelectDirectory}
            onReauthorizeDirectory={onReauthorizeDirectory}
            onImportDirectory={onImportDirectory}
            onRequestFolderImport={onRequestFolderImport}
            onExportBackup={onExportBackup}
            onRequestImportBackup={onRequestImportBackup}
          />
        </RailMenu>
      ) : null}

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
